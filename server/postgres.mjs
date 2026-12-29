// Keeps everything in Postgres, for a planner on Vercel. Works with any Postgres; the Deploy button sets one up.
import { LIMIT } from './core.mjs';

const TABLES = `
  CREATE TABLE IF NOT EXISTS users(id SERIAL PRIMARY KEY, name TEXT NOT NULL, pass TEXT NOT NULL, seq BIGINT NOT NULL DEFAULT 0, made BIGINT NOT NULL);
  CREATE UNIQUE INDEX IF NOT EXISTS users_name ON users(lower(name));
  CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, ends BIGINT NOT NULL);
  CREATE TABLE IF NOT EXISTS docs(uid INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, col TEXT NOT NULL, id TEXT NOT NULL, u BIGINT NOT NULL, seq BIGINT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(uid, col, id));
  CREATE INDEX IF NOT EXISTS docs_seq ON docs(uid, seq);
  CREATE TABLE IF NOT EXISTS tries(k TEXT PRIMARY KEY, n INTEGER NOT NULL, until BIGINT NOT NULL);
  CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT NOT NULL);`;
const user = (r) => r && { ...r, seq: Number(r.seq), made: Number(r.made) };

/** pool: from the pg package. The tables make themselves on first use. */
export function postgresStore(pool) {
  let made = null; // two copies starting at once take turns, because CREATE IF NOT EXISTS can still collide
  const tables = () => (made ??= (async () => { const c = await pool.connect(); try { await c.query('BEGIN'); await c.query('SELECT pg_advisory_xact_lock(20270101)'); await c.query(TABLES); await c.query('COMMIT'); } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); } })().catch((e) => { made = null; throw e; }));
  const q = async (text, args) => { await tables(); return (await pool.query(text, args)).rows; }; const one = async (text, args) => (await q(text, args))[0];
  return {
    user: async (name) => user(await one('SELECT * FROM users WHERE lower(name) = lower($1)', [name])), count: async () => Number((await one('SELECT count(*) n FROM users')).n),
    addUser: async (name, pass) => { await q('INSERT INTO users(name, pass, made) VALUES($1, $2, $3) ON CONFLICT DO NOTHING', [name, pass, Date.now()]); }, setPass: async (id, pass) => { await q('UPDATE users SET pass = $1 WHERE id = $2', [pass, id]); }, dropUser: async (id) => { await q('DELETE FROM users WHERE id = $1', [id]); },
    addSession: async (token, uid, ends) => { const now = Date.now(); await q('DELETE FROM sessions WHERE ends <= $1', [now]); await q('DELETE FROM tries WHERE until <= $1', [now]); await q('INSERT INTO sessions VALUES($1, $2, $3)', [token, uid, ends]); },
    session: async (token, now) => user(await one('SELECT u.* FROM sessions s JOIN users u ON u.id = s.uid WHERE s.token = $1 AND s.ends > $2', [token, now])), dropSession: async (token) => { await q('DELETE FROM sessions WHERE token = $1', [token]); }, dropSessions: async (uid) => { await q('DELETE FROM sessions WHERE uid = $1', [uid]); },
    hit: async (key, ms) => { const now = Date.now(); const r = await one('INSERT INTO tries AS t VALUES($1, 1, $2) ON CONFLICT(k) DO UPDATE SET n = CASE WHEN t.until < $3 THEN 1 ELSE t.n + 1 END, until = CASE WHEN t.until < $3 THEN $2 ELSE t.until END RETURNING n, until', [key, now + ms, now]); return { n: r.n, until: Number(r.until) }; },
    forgive: async (key) => { await q('DELETE FROM tries WHERE k = $1', [key]); },
    meta: async (k) => (await one('SELECT v FROM meta WHERE k = $1', [k]))?.v, setMeta: async (k, v) => { await q('INSERT INTO meta VALUES($1, $2) ON CONFLICT(k) DO UPDATE SET v = excluded.v', [k, v]); },
    async exchange(uid, keys, cursor, merge) {
      await tables(); const c = await pool.connect();
      try {
        await c.query('BEGIN'); let m = { fix: [], bad: [], saves: [] };
        if (keys.length) { // locking the person's row makes two devices take turns
          const me = (await c.query('SELECT seq FROM users WHERE id = $1 FOR UPDATE', [uid])).rows[0]; const use = (await c.query('SELECT count(*) n, coalesce(sum(length(body)), 0) bytes FROM docs WHERE uid = $1', [uid])).rows[0];
          const cur = (await c.query('SELECT d.col, d.id, d.u, d.body FROM docs d JOIN (SELECT DISTINCT * FROM unnest($2::text[], $3::text[]) AS k(col, id)) k ON d.col = k.col AND d.id = k.id WHERE d.uid = $1', [uid, keys.map((k) => k[0]), keys.map((k) => k[1])])).rows;
          m = merge({ have: new Map(cur.map((d) => [`${d.col}/${d.id}`, { u: Number(d.u), body: d.body }])), n: Number(use.n), bytes: Number(use.bytes), seq: Number(me.seq) }); const s = m.saves;
          if (s.length) { await c.query('INSERT INTO docs SELECT $1, * FROM unnest($2::text[], $3::text[], $4::bigint[], $5::bigint[], $6::text[]) ON CONFLICT(uid, col, id) DO UPDATE SET u = excluded.u, seq = excluded.seq, body = excluded.body', [uid, s.map((x) => x.col), s.map((x) => x.id), s.map((x) => x.u), s.map((x) => x.seq), s.map((x) => x.body)]); await c.query('UPDATE users SET seq = $1 WHERE id = $2', [m.seq, uid]); }
        } else m = merge({ have: new Map(), n: 0, bytes: 0, seq: 0 }); // nothing usable was sent, but say so
        const rows = (await c.query('SELECT col, body, seq FROM (SELECT col, body, seq, sum(octet_length(body)) OVER (ORDER BY seq) - octet_length(body) AS before FROM (SELECT * FROM docs WHERE uid = $1 AND seq > $2 ORDER BY seq LIMIT $3) p) x WHERE before < $4 ORDER BY seq', [uid, cursor, LIMIT.page, LIMIT.reply])).rows.map((x) => ({ ...x, seq: Number(x.seq) }));
        const more = rows.length > 0 && (await c.query('SELECT 1 FROM docs WHERE uid = $1 AND seq > $2 LIMIT 1', [uid, rows.at(-1).seq])).rows.length > 0;
        await c.query('COMMIT'); return { fix: m.fix, bad: m.bad, rows, more };
      } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
    },
  };
}

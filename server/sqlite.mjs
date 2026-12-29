// Keeps everything in one SQLite file, for a planner on your own computer.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { LIMIT } from './core.mjs';

export function openDb(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dir, 'saal.db'));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, pass TEXT NOT NULL, seq INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, ends INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS docs(user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, col TEXT NOT NULL, id TEXT NOT NULL, u INTEGER NOT NULL, seq INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(user, col, id)) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS docs_seq ON docs(user, seq);
    CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY, v TEXT NOT NULL);`);
  return db;
}


export function sqliteStore(db) {
  const q = (sql) => db.prepare(sql);
  const sql = {
    user: q('SELECT * FROM users WHERE name = ?'), byId: q('SELECT * FROM users WHERE id = ?'), count: q('SELECT count(*) n FROM users'), addUser: q('INSERT INTO users(name, pass, made) VALUES(?, ?, ?)'), setPass: q('UPDATE users SET pass = ? WHERE id = ?'), dropUser: q('DELETE FROM users WHERE id = ?'),
    addSession: q('INSERT INTO sessions VALUES(?, ?, ?)'), session: q('SELECT user FROM sessions WHERE token = ? AND ends > ?'), dropSession: q('DELETE FROM sessions WHERE token = ?'), dropSessions: q('DELETE FROM sessions WHERE user = ?'), prune: q('DELETE FROM sessions WHERE ends <= ?'),
    doc: q('SELECT u, body FROM docs WHERE user = ? AND col = ? AND id = ?'), usage: q('SELECT count(*) n, coalesce(sum(length(body)), 0) bytes FROM docs WHERE user = ?'), save: q('INSERT INTO docs VALUES(?, ?, ?, ?, ?, ?) ON CONFLICT(user, col, id) DO UPDATE SET u = excluded.u, seq = excluded.seq, body = excluded.body'),
    since: q('SELECT col, body, seq FROM docs WHERE user = ? AND seq > ? ORDER BY seq LIMIT ?'), seq: q('UPDATE users SET seq = ? WHERE id = ?'), meta: q('SELECT v FROM meta WHERE k = ?'), setMeta: q('INSERT INTO meta VALUES(?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v'),
  };
  return {
    prune: () => sql.prune.run(Date.now()),
    user: async (name) => sql.user.get(name), count: async () => sql.count.get().n, addUser: async (name, pass) => { sql.addUser.run(name, pass, Date.now()); }, setPass: async (id, pass) => { sql.setPass.run(pass, id); }, dropUser: async (id) => { sql.dropUser.run(id); },
    addSession: async (token, user, ends) => { sql.addSession.run(token, user, ends); }, session: async (token, now) => { const s = sql.session.get(token, now); return s && sql.byId.get(s.user); }, dropSession: async (token) => { sql.dropSession.run(token); }, dropSessions: async (user) => { sql.dropSessions.run(user); },
    meta: async (k) => sql.meta.get(k)?.v, setMeta: async (k, v) => { sql.setMeta.run(k, v); },
    /** No awaits between BEGIN and COMMIT, so two devices can never get in between each other. */
    async exchange(user, keys, cursor, merge) {
      db.exec('BEGIN IMMEDIATE');
      try {
        const have = new Map(); for (const [c, id] of keys) { const d = sql.doc.get(user, c, id); if (d) have.set(`${c}/${id}`, d); }
        const m = merge({ have, ...sql.usage.get(user), seq: sql.byId.get(user).seq }); for (const s of m.saves) sql.save.run(user, s.col, s.id, s.u, s.seq, s.body); if (m.saves.length) sql.seq.run(m.seq, user);
        const rows = []; let size = 0; let more = false; for (const x of sql.since.iterate(user, cursor, LIMIT.page + 1)) { if (rows.length && (rows.length >= LIMIT.page || size + x.body.length > LIMIT.reply)) { more = true; break; } size += x.body.length; rows.push(x); }
        db.exec('COMMIT'); return { fix: m.fix, bad: m.bad, rows, more };
      } catch (e) { db.exec('ROLLBACK'); throw e; }
    },
  };
}

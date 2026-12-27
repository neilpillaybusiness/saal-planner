#!/usr/bin/env node
// Saal server: serves the planner and, for people who sign in, keeps their devices in step.
// No dependencies. Needs Node 22.13 or newer. Data lives in one SQLite file.
//
//   node server/server.mjs                 start (http://localhost:8080)
//   node server/server.mjs adduser mira    create an account (asks for a password)
//   node server/server.mjs passwd mira     set a new password, signs that person out everywhere
//   node server/server.mjs users           list accounts
//
// Settings (environment variables), all optional:
//   PORT=8080  HOST=0.0.0.0  DATA_DIR=./data
//   SIGNUP=first | open | closed   who can create an account from the sign-in screen (first = only the first person)
//   SIGNUP_CODE=...                when set, anybody with this code can create an account
//   TRUST_PROXY=1                  set when behind Caddy, nginx, Cloudflare and so on
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { DatabaseSync } from 'node:sqlite';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb);
const HERE = dirname(fileURLToPath(import.meta.url));
const COLS = new Set(['settings', 'events', 'cats', 'tasks', 'habits', 'checks', 'logs', 'meals', 'mealTemplates', 'workouts', 'goals', 'wheels', 'maps', 'notes', 'books', 'pods', 'tx', 'bills', 'budgets', 'pots', 'debts', 'content', 'deals', 'bizweeks', 'reviews', 'plans', 'feeds']);
const MB = 1024 * 1024; const DAY = 86_400_000; const SESSION_DAYS = 90;
const LIMIT = { body: 8 * MB, doc: 512 * 1024, docs: 100_000, bytes: 100 * MB, page: 2000, feed: 4 * MB };
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Cross-Origin-Opener-Policy': 'same-origin', 'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};
class Oops extends Error { constructor(status, message) { super(message); this.status = status; } }

export function openDb(dir) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(join(dir, 'saal.db'));
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=4000;
    CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, pass TEXT NOT NULL, seq INTEGER NOT NULL DEFAULT 0, made INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, ends INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS docs(user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, col TEXT NOT NULL, id TEXT NOT NULL, u INTEGER NOT NULL, seq INTEGER NOT NULL, body TEXT NOT NULL, PRIMARY KEY(user, col, id)) WITHOUT ROWID;
    CREATE INDEX IF NOT EXISTS docs_seq ON docs(user, seq);`);
  return db;
}

// ---- passwords ------------------------------------------------------------
const N = 2 ** 15; const SOPT = { N, r: 8, p: 1, maxmem: 64 * MB };
async function hashPass(p) { const salt = randomBytes(16); return `${salt.toString('base64')}.${(await scrypt(p.normalize('NFKC'), salt, 32, SOPT)).toString('base64')}`; }
async function checkPass(p, stored) { const [s, h] = stored.split('.').map((x) => Buffer.from(x, 'base64')); return timingSafeEqual(h, await scrypt(p.normalize('NFKC'), s, 32, SOPT)); }
const DUMMY = await hashPass(randomBytes(12).toString('hex')); // so a wrong name takes as long as a wrong password
const sha = (s) => createHash('sha256').update(s).digest('hex');
const same = (a, b) => timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
function checkName(n) { if (typeof n !== 'string' || !/^[\p{L}\p{N}._@+-]{2,64}$/u.test(n)) throw new Oops(400, 'Pick a name of 2 to 64 letters, numbers, dots or dashes.'); return n; }
function checkNew(p) { if (typeof p !== 'string' || p.length < 8 || p.length > 200) throw new Oops(400, 'Use a password of at least 8 characters.'); return p; }

// ---- outgoing calendar fetch, locked to public addresses --------------------
const BLOCKED = new BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) BLOCKED.addSubnet(a, n, 'ipv4');
const GLOBAL6 = new BlockList(); GLOBAL6.addSubnet('2000::', 3, 'ipv6');
for (const [a, n] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) BLOCKED.addSubnet(a, n, 'ipv6');
export const isPublic = (ip) => (isIP(ip) === 4 ? !BLOCKED.check(ip, 'ipv4') : isIP(ip) === 6 ? GLOBAL6.check(ip, 'ipv6') && !BLOCKED.check(ip, 'ipv6') : false);
async function fetchFeed(raw, hops = 3) {
  let url; try { url = new URL(String(raw).replace(/^webcals?:/i, 'https:')); } catch { throw new Oops(400, 'That is not a web address.'); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || (url.port && !['80', '443'].includes(url.port))) throw new Oops(400, 'Use the https address your calendar gives you.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const ips = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true }).catch(() => { throw new Oops(400, 'That address could not be found.'); });
  if (!ips.length || !ips.every((i) => isPublic(i.address))) throw new Oops(400, 'That address is not on the public internet.');
  const pin = ips[0]; // connect to exactly the address that was checked, so DNS cannot change its answer in between
  return new Promise((ok, no) => {
    const fail = (m) => no(new Oops(502, m));
    const req = (url.protocol === 'https:' ? https : http).get(url, { lookup: (_h, o, cb) => (o.all ? cb(null, [pin]) : cb(null, pin.address, pin.family)), headers: { 'User-Agent': 'calendar-subscriber', Accept: 'text/calendar' }, signal: AbortSignal.timeout(12_000) }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.destroy(); if (!hops) return fail('That address redirects too many times.'); let next; try { next = new URL(res.headers.location, url).href; } catch { return fail('That address redirects somewhere broken.'); } return fetchFeed(next, hops - 1).then(ok, no); }
      if (res.statusCode !== 200) { res.destroy(); return fail(`The calendar answered with ${res.statusCode}.`); }
      let size = 0; const parts = []; res.on('data', (c) => { size += c.length; if (size > LIMIT.feed) { res.destroy(); fail('That calendar is too large.'); } else parts.push(c); });
      res.on('end', () => { const t = Buffer.concat(parts).toString('utf8'); /^\uFEFF?\s*BEGIN:VCALENDAR/i.test(t) ? ok(t) : fail('That address does not lead to a calendar.'); }); res.on('error', () => fail('The calendar stopped answering.'));
    }); req.on('error', () => fail('The calendar did not answer.'));
  });
}

// ---- app --------------------------------------------------------------------
export function createApp({ dataDir, dist, signup = 'first', code = '', trustProxy = false } = {}) {
  const db = openDb(dataDir); const root = resolve(dist); const q = (sql) => db.prepare(sql);
  const sql = {
    user: q('SELECT * FROM users WHERE name = ?'), byId: q('SELECT * FROM users WHERE id = ?'), count: q('SELECT count(*) n FROM users'), addUser: q('INSERT INTO users(name, pass, made) VALUES(?, ?, ?)'), setPass: q('UPDATE users SET pass = ? WHERE id = ?'), dropUser: q('DELETE FROM users WHERE id = ?'),
    addSession: q('INSERT INTO sessions VALUES(?, ?, ?)'), session: q('SELECT user FROM sessions WHERE token = ? AND ends > ?'), dropSession: q('DELETE FROM sessions WHERE token = ?'), dropSessions: q('DELETE FROM sessions WHERE user = ?'), prune: q('DELETE FROM sessions WHERE ends <= ?'),
    doc: q('SELECT u, body FROM docs WHERE user = ? AND col = ? AND id = ?'), usage: q('SELECT count(*) n, coalesce(sum(length(body)), 0) b FROM docs WHERE user = ?'), save: q('INSERT INTO docs VALUES(?, ?, ?, ?, ?, ?) ON CONFLICT(user, col, id) DO UPDATE SET u = excluded.u, seq = excluded.seq, body = excluded.body'),
    since: q('SELECT col, body, seq FROM docs WHERE user = ? AND seq > ? ORDER BY seq LIMIT ?'), seq: q('UPDATE users SET seq = ? WHERE id = ?'),
  };
  // Rate limits, in memory. Key → recent attempts.
  const tries = new Map(); const sweep = setInterval(() => { const t = Date.now(); for (const [k, v] of tries) if (v.until < t) tries.delete(k); sql.prune.run(t); }, 60_000); sweep.unref();
  const limit = (key, max, mins) => { const t = Date.now(); const v = tries.get(key); if (!v || v.until < t) { tries.set(key, { n: 1, until: t + mins * 60_000 }); return; } if (++v.n > max) throw new Oops(429, `Too many tries. Wait ${Math.max(1, Math.ceil((v.until - t) / 60_000))} minutes and try again.`); };
  const ipOf = (req) => (trustProxy && String(req.headers['x-forwarded-for'] ?? '').split(',').pop().trim()) || req.socket.remoteAddress || '?';
  const isHttps = (req) => !!req.socket.encrypted || (trustProxy && req.headers['x-forwarded-proto'] === 'https');
  const tokenOf = (req) => /(?:^|;\s*)saal=([\w-]{43})(?:;|$)/.exec(req.headers.cookie ?? '')?.[1];
  const who = (req) => { const t = tokenOf(req); const s = t && sql.session.get(sha(t), Date.now()); const u = s && sql.byId.get(s.user); if (!u) throw new Oops(401, 'Please sign in again.'); return u; };
  const cookie = (req, value, age) => `saal=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${isHttps(req) ? '; Secure' : ''}`;
  const signIn = (req, res, u) => { const t = randomBytes(32).toString('base64url'); sql.addSession.run(sha(t), u.id, Date.now() + SESSION_DAYS * DAY); res.setHeader('Set-Cookie', cookie(req, t, SESSION_DAYS * 86400)); return { user: u.name }; };
  const canSignUp = () => (code ? 'code' : signup === 'open' || (signup === 'first' && sql.count.get().n === 0) ? 'open' : 'closed');
  const readJson = async (req, max = 4096) => {
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new Oops(415, 'Send JSON.');
    let size = 0; const parts = []; for await (const c of req) { size += c.length; if (size > max) throw new Oops(413, 'That is too much to send at once.'); parts.push(c); }
    try { const j = JSON.parse(Buffer.concat(parts).toString('utf8')); if (j && typeof j === 'object' && !Array.isArray(j)) return j; } catch { /* falls through */ } throw new Oops(400, 'That request could not be read.');
  };
  const sync = (u, b) => {
    // A tab left open from another person's session must never write into this one.
    if (typeof b.user === 'string' && b.user.toLowerCase() !== u.name.toLowerCase()) throw new Oops(409, 'Somebody else is signed in now.');
    const fix = []; const bad = [];
    const docs = Array.isArray(b.docs) ? b.docs : []; const cursor = Number.isSafeInteger(b.cursor) && b.cursor >= 0 ? b.cursor : 0; if (docs.length > 5000) throw new Oops(413, 'Send fewer records at once.');
    db.exec('BEGIN IMMEDIATE');
    try {
      let { seq } = sql.byId.get(u.id); const use = sql.usage.get(u.id); let { n, b: bytes } = use; const cap = Date.now() + 10 * 60_000;
      for (const x of docs) {
        const d = x?.d; if (!COLS.has(x?.c) || !d || typeof d !== 'object' || typeof d.id !== 'string' || !d.id || d.id.length > 200 || !Number.isFinite(d.u)) { bad.push(`${x?.c}/${d?.id}`.slice(0, 260)); continue; }
        const ts = Math.min(Math.floor(d.u), cap); const body = JSON.stringify({ ...d, u: ts }); if (Buffer.byteLength(body) > LIMIT.doc) { bad.push(`${x.c}/${d.id}`); continue; }
        const cur = sql.doc.get(u.id, x.c, d.id); if (cur && cur.u >= ts) { if (cur.body !== body) fix.push({ c: x.c, d: JSON.parse(cur.body) }); continue; } // the newer copy wins, and the sender is told what it is
        if (ts !== d.u) fix.push({ c: x.c, d: JSON.parse(body) });
        if (!cur && ++n > LIMIT.docs) throw new Oops(413, 'This account is full.'); bytes += body.length - (cur ? cur.body.length : 0); if (bytes > LIMIT.bytes) throw new Oops(413, 'This account is full.');
        sql.save.run(u.id, x.c, d.id, ts, ++seq, body);
      }
      sql.seq.run(seq, u.id); const rows = sql.since.all(u.id, cursor, LIMIT.page); db.exec('COMMIT');
      return { fix, bad, cursor: rows.length ? rows.at(-1).seq : Math.max(cursor, 0), more: rows.length === LIMIT.page, docs: rows.map((r) => ({ c: r.col, d: JSON.parse(r.body) })) };
    } catch (e) { db.exec('ROLLBACK'); throw e; }
  };
  const api = {
    'GET /api/info': (req) => { let user = null; try { user = who(req).name; } catch { /* signed out */ } return { saal: 1, signup: canSignUp(), user }; },
    'POST /api/signup': async (req, res) => {
      const b = await readJson(req); limit(`up:${ipOf(req)}`, 10, 60); const mode = canSignUp(); if (mode === 'closed') throw new Oops(403, 'New accounts are closed here. Ask whoever runs this planner.');
      if (mode === 'code' && !(typeof b.code === 'string' && same(b.code, code))) throw new Oops(403, 'That invite code is not right.');
      const name = checkName(b.name); const pass = await hashPass(checkNew(b.pass)); if (canSignUp() === 'closed') throw new Oops(403, 'New accounts are closed here.'); if (sql.user.get(name)) throw new Oops(409, 'That name is taken.');
      sql.addUser.run(name, pass, Date.now()); return signIn(req, res, sql.user.get(name));
    },
    'POST /api/login': async (req, res) => {
      const b = await readJson(req); const name = String(b.name ?? '').slice(0, 64); limit(`ip:${ipOf(req)}`, 30, 15); limit(`in:${ipOf(req)}:${name.toLowerCase()}`, 8, 15); limit(`name:${name.toLowerCase()}`, 60, 15);
      const u = sql.user.get(name); const ok = await checkPass(String(b.pass ?? '').slice(0, 200), u?.pass ?? DUMMY); if (!u || !ok) throw new Oops(401, 'That name and password do not match.'); return signIn(req, res, u);
    },
    'POST /api/logout': (req, res) => { const t = tokenOf(req); if (t) sql.dropSession.run(sha(t)); res.setHeader('Set-Cookie', cookie(req, '', 0)); return { ok: 1 }; },
    'POST /api/password': async (req, res) => { const u = who(req); const b = await readJson(req); limit(`pw:${u.id}`, 8, 15); if (!(await checkPass(String(b.old ?? '').slice(0, 200), u.pass))) throw new Oops(403, 'Your current password is not right.'); sql.setPass.run(await hashPass(checkNew(b.pass)), u.id); sql.dropSessions.run(u.id); return signIn(req, res, u); },
    'POST /api/delete-account': async (req, res) => { const u = who(req); const b = await readJson(req); limit(`pw:${u.id}`, 8, 15); if (!(await checkPass(String(b.pass ?? '').slice(0, 200), u.pass))) throw new Oops(403, 'That password is not right.'); sql.dropUser.run(u.id); res.setHeader('Set-Cookie', cookie(req, '', 0)); return { ok: 1 }; },
    'POST /api/sync': async (req) => { const u = who(req); limit(`sy:${u.id}`, 600, 5); return sync(u, await readJson(req, LIMIT.body)); },
    'POST /api/feed': async (req) => { const u = who(req); const b = await readJson(req); limit(`fd:${u.id}`, 60, 10); return { text: await fetchFeed(b.url) }; },
  };
  const serveFile = (req, res, path) => {
    let p; try { p = normalize(decodeURIComponent(path)); } catch { throw new Oops(400, 'Bad address.'); }
    let file = join(root, p); if (file !== root && !file.startsWith(root + sep)) throw new Oops(404, 'Not found.'); if (file === root || p.endsWith('/')) file = join(root, 'index.html');
    if (!existsSync(file) || !statSync(file).isFile()) throw new Oops(404, 'Not found.');
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Content-Length': statSync(file).size, 'Cache-Control': p.startsWith(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache' });
    if (req.method === 'HEAD') return res.end(); pipeline(createReadStream(file), res, () => {}); // closes the file even when the visitor leaves early
  };
  const server = http.createServer(async (req, res) => {
    for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v); if (isHttps(req)) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    try {
      const path = (req.url ?? '/').split('?')[0];
      if (path.startsWith('/api/')) {
        const fn = api[`${req.method} ${path}`]; if (!fn) throw new Oops(404, 'Not found.');
        if (req.method === 'POST') { const o = req.headers.origin; if (o) { let h; try { h = new URL(o).host; } catch { h = ''; } const hosts = [req.headers.host, trustProxy ? req.headers['x-forwarded-host'] : undefined]; if (!hosts.includes(h)) throw new Oops(403, 'That request came from another site.'); } }
        const out = await fn(req, res); res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); return res.end(JSON.stringify(out));
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new Oops(405, 'Not allowed.'); serveFile(req, res, path);
    } catch (e) {
      const known = e instanceof Oops; if (!known) console.error(new Date().toISOString(), req.method, (req.url ?? '').split('?')[0], e);
      if (res.headersSent) return res.destroy(); res.writeHead(known ? e.status : 500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Connection: 'close' }); res.end(JSON.stringify({ error: known ? e.message : 'Something went wrong on the server.' }));
    }
  });
  server.headersTimeout = 15_000; server.requestTimeout = 60_000; server.on('close', () => { clearInterval(sweep); db.close(); });
  return { server, db };
}

// ---- command line -------------------------------------------------------------
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = process.env; const dataDir = resolve(env.DATA_DIR ?? join(HERE, '..', 'data')); const [cmd, name] = process.argv.slice(2);
  if (cmd) {
    const db = openDb(dataDir);
    const ask = async () => { if (!process.stdin.isTTY) { let s = ''; for await (const c of process.stdin) s += c; return s.replace(/\r?\n$/, ''); } const rl = createInterface({ input: process.stdin, output: process.stdout }); const a = await rl.question('Password (at least 8 characters, shown as you type): '); rl.close(); return a; };
    try {
      if (cmd === 'users') for (const u of db.prepare('SELECT u.name, u.made, count(d.id) n FROM users u LEFT JOIN docs d ON d.user = u.id GROUP BY u.id').all()) console.log(`${u.name}\tsince ${new Date(u.made).toISOString().slice(0, 10)}\t${u.n} records`);
      else if (cmd === 'adduser') { checkName(name); db.prepare('INSERT INTO users(name, pass, made) VALUES(?, ?, ?)').run(name, await hashPass(checkNew(await ask())), Date.now()); console.log(`Created ${name}.`); }
      else if (cmd === 'passwd') { const u = db.prepare('SELECT id FROM users WHERE name = ?').get(checkName(name)); if (!u) throw new Oops(404, `There is no account called ${name}.`); db.prepare('UPDATE users SET pass = ? WHERE id = ?').run(await hashPass(checkNew(await ask())), u.id); db.prepare('DELETE FROM sessions WHERE user = ?').run(u.id); console.log(`New password set for ${name}.`); }
      else throw new Oops(400, 'Commands: adduser <name>, passwd <name>, users');
    } catch (e) { console.error(/UNIQUE/.test(e.message) ? 'That name is taken.' : e.message); process.exitCode = 1; } finally { db.close(); }
  } else {
    const dist = join(HERE, '..', 'dist'); if (!existsSync(join(dist, 'index.html'))) { console.error('The planner is not built yet. Run: npm install && npm run build'); process.exit(1); }
    const signup = env.SIGNUP ?? 'first'; if (!['first', 'open', 'closed'].includes(signup)) { console.error('SIGNUP must be first, open or closed.'); process.exit(1); }
    const { server } = createApp({ dataDir, dist, signup, code: env.SIGNUP_CODE ?? '', trustProxy: env.TRUST_PROXY === '1' }); const port = Number(env.PORT ?? 8080);
    server.listen(port, env.HOST ?? '0.0.0.0', () => console.log(`Saal is running at http://localhost:${port}  (data in ${dataDir})`));
    for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { server.close(() => process.exit(0)); server.closeAllConnections(); });
  }
}

#!/usr/bin/env node
// Saal server: serves the planner and, for people who sign in, keeps their devices in step.
// Needs Node 22.13 or newer. Data lives in one SQLite file, or in Postgres when DATABASE_URL is set.
//
//   node server/server.mjs                 start (http://localhost:8080)
//   node server/server.mjs adduser mira    create an account (asks for a password)
//   node server/server.mjs passwd mira     set a new password, signs that person out everywhere
//   node server/server.mjs users           list accounts
//
// Settings (environment variables), all optional:
//   PORT=8080  HOST=0.0.0.0  DATA_DIR=./data
//   DATABASE_URL=postgres://...    keep the planner in Postgres instead of a file, for hosts that forget their files
//   SIGNUP=first | open | closed   who can create an account from the sign-in screen (first = only the first person)
//   SIGNUP_CODE=...                when set, anybody with this code can create an account
//   PLANNER_PASSWORD=...           when set, the planner is one person's, and nothing opens without this password
//   UPDATE_HOOK=https://...        a deploy hook, so that Update now works in the planner
//   TRUST_PROXY=1                  set when behind Caddy, nginx, Cloudflare and so on
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import http from 'node:http';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { checkName, checkNew, createCore, hashPass, HEADERS, isPublic, Oops } from './core.mjs';
import { openDb, sqliteStore } from './sqlite.mjs';

export { isPublic, openDb };
const HERE = dirname(fileURLToPath(import.meta.url)); const VERSION = JSON.parse(readFileSync(join(HERE, '..', 'package.json'), 'utf8')).version;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.woff': 'font/woff', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.txt': 'text/plain; charset=utf-8' };

/** Give it a dataDir for a SQLite file, or a ready-made store. */
export function createApp({ dataDir, store: other, dist, signup = 'first', code = '', owner = '', trustProxy = false, ...more } = {}) {
  const db = other ? null : openDb(dataDir); const root = resolve(dist); const store = other ?? sqliteStore(db); const handle = createCore({ store, signup, code, owner, version: VERSION, ...more });
  const sweep = setInterval(() => store.prune?.(), 60_000); sweep.unref();
  const ipOf = (req) => (trustProxy && String(req.headers['x-forwarded-for'] ?? '').split(',').pop().trim()) || req.socket.remoteAddress || '?';
  const isHttps = (req) => !!req.socket.encrypted || (trustProxy && req.headers['x-forwarded-proto'] === 'https');
  const serveFile = (req, res, path) => {
    let p; try { p = normalize(decodeURIComponent(path)); } catch { throw new Oops(400, 'Bad address.'); }
    let file = join(root, p); if (file !== root && !file.startsWith(root + sep)) throw new Oops(404, 'Not found.'); if (file === root || p.endsWith('/')) file = join(root, 'index.html');
    if (!existsSync(file) || !statSync(file).isFile()) throw new Oops(404, 'Not found.');
    res.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Content-Length': statSync(file).size, 'Cache-Control': p.startsWith(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache' });
    if (req.method === 'HEAD') return res.end(); pipeline(createReadStream(file), res, () => {}); // closes the file even when the visitor leaves early
  };
  const server = http.createServer(async (req, res) => {
    for (const [k, v] of Object.entries(HEADERS)) res.setHeader(k, v); if (isHttps(req)) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
    const [path, search = ''] = (req.url ?? '/').split('?');
    try {
      if (path.startsWith('/api/')) {
        const a = await handle({ method: req.method, path, query: new URLSearchParams(search), headers: req.headers, hosts: [req.headers.host, trustProxy ? req.headers['x-forwarded-host'] : undefined], https: isHttps(req), ip: ipOf(req), body: req });
        if (a.status !== 200) a.headers.Connection = 'close'; res.writeHead(a.status, a.headers); return res.end(JSON.stringify(a.json));
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') throw new Oops(405, 'Not allowed.'); serveFile(req, res, path);
    } catch (e) {
      const known = e instanceof Oops; if (!known) console.error(new Date().toISOString(), req.method, path, e);
      if (res.headersSent) return res.destroy(); res.writeHead(known ? e.status : 500, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Connection: 'close' }); res.end(JSON.stringify({ error: known ? e.message : 'Something went wrong on the server.' }));
    }
  });
  server.headersTimeout = 15_000; server.requestTimeout = 60_000; server.on('close', () => { clearInterval(sweep); db?.close(); });
  return { server, db };
}

// ---- command line -------------------------------------------------------------
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const env = process.env; const dataDir = resolve(env.DATA_DIR ?? join(HERE, '..', 'data')); const [cmd, name] = process.argv.slice(2);
  if (cmd) {
    if (env.DATABASE_URL) { console.error('These commands are for the SQLite file. With DATABASE_URL, change PLANNER_PASSWORD instead.'); process.exit(1); }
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
    const owner = env.PLANNER_PASSWORD ?? ''; if (owner && owner.length < 8) { console.error('PLANNER_PASSWORD needs at least 8 characters.'); process.exit(1); }
    let store; if (env.DATABASE_URL) { const { default: pg } = await import('pg'); const { postgresStore } = await import('./postgres.mjs'); const pool = new pg.Pool({ connectionString: env.DATABASE_URL, max: 4, idleTimeoutMillis: 5000, connectionTimeoutMillis: 10_000 }); pool.on('error', (e) => console.error('database', e.message)); store = postgresStore(pool); }
    // On a host with its own database the address is public from the first minute, so the password is not optional.
    const problem = env.DATABASE_URL && owner.length < 8 ? 'password' : env.RENDER && !env.DATABASE_URL ? 'database' : null;
    const { server } = createApp({ dataDir, store, problem, host: env.RENDER ? 'render' : 'own', hook: env.UPDATE_HOOK ?? '', dist, signup, owner, code: env.SIGNUP_CODE ?? '', trustProxy: env.TRUST_PROXY === '1' }); const port = Number(env.PORT ?? 8080);
    server.listen(port, env.HOST ?? '0.0.0.0', () => console.log(`Saal is running at http://localhost:${port}  (data in ${store ? 'Postgres' : dataDir})`));
    for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { server.close(() => process.exit(0)); server.closeAllConnections(); });
  }
}

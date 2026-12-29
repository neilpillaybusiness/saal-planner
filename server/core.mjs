// What the planner's server does, whatever it runs on: accounts, the password, syncing, calendars and the update check.
// server.mjs runs it on your own computer with a SQLite file; ../api/index.mjs runs it on Vercel with Postgres.
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { lookup } from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP } from 'node:net';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb);
const COLS = new Set(['settings', 'events', 'cats', 'tasks', 'habits', 'checks', 'logs', 'meals', 'mealTemplates', 'workouts', 'goals', 'wheels', 'maps', 'notes', 'books', 'pods', 'tx', 'bills', 'budgets', 'pots', 'debts', 'content', 'deals', 'bizweeks', 'reviews', 'plans', 'feeds']);
const MB = 1024 * 1024; const DAY = 86_400_000; const SESSION_DAYS = 90; const DEVICE_DAYS = 400; const CHECK_HOURS = 6;
/** One answer stays under 4 MB, because Vercel refuses anything above 4.5. */
export const LIMIT = { body: 8 * MB, doc: 512 * 1024, docs: 100_000, bytes: 100 * MB, page: 2000, reply: 3 * MB, feed: 4 * MB, ai: 3 * MB };
export const REPO = 'neilpillaybusiness/saal-planner'; const OWNER = 'owner';
export const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' https://api.anthropic.com https://generativelanguage.googleapis.com https://api.openai.com https://openrouter.ai https://api.groq.com https://api.mistral.ai https://api.deepseek.com https://api.x.ai; worker-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY', 'Cross-Origin-Opener-Policy': 'same-origin', 'Permissions-Policy': 'camera=(), microphone=(self), geolocation=()',
};
export class Oops extends Error { constructor(status, message) { super(message); this.status = status; } }

// ---- passwords ------------------------------------------------------------
const N = 2 ** 15; const SOPT = { N, r: 8, p: 1, maxmem: 64 * MB };
export async function hashPass(p) { const salt = randomBytes(16); return `${salt.toString('base64')}.${(await scrypt(p.normalize('NFKC'), salt, 32, SOPT)).toString('base64')}`; }
async function checkPass(p, stored) { const [s, h] = stored.split('.').map((x) => Buffer.from(x, 'base64')); return timingSafeEqual(h, await scrypt(p.normalize('NFKC'), s, 32, SOPT)); }
const DUMMY = await hashPass(randomBytes(12).toString('hex')); // so a wrong name takes as long as a wrong password
const sha = (s) => createHash('sha256').update(s).digest('hex');
const same = (a, b) => timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));
export function checkName(n) { if (typeof n !== 'string' || !/^[\p{L}\p{N}._@+-]{2,64}$/u.test(n)) throw new Oops(400, 'Pick a name of 2 to 64 letters, numbers, dots or dashes.'); return n; }
export function checkNew(p) { if (typeof p !== 'string' || p.length < 8 || p.length > 200) throw new Oops(400, 'Use a password of at least 8 characters.'); return p; }

// ---- outgoing calendar fetch, locked to public addresses --------------------
const BLOCKED = new BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4]]) BLOCKED.addSubnet(a, n, 'ipv4');
const GLOBAL6 = new BlockList(); GLOBAL6.addSubnet('2000::', 3, 'ipv6');
for (const [a, n] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]) BLOCKED.addSubnet(a, n, 'ipv6');
export const isPublic = (ip) => (isIP(ip) === 4 ? !BLOCKED.check(ip, 'ipv4') : isIP(ip) === 6 ? GLOBAL6.check(ip, 'ipv6') && !BLOCKED.check(ip, 'ipv6') : false);
/** Checks that an address is on the public internet, and returns the exact machine to connect to, so DNS cannot change its answer in between. */
async function publicAddress(url) {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const ips = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true }).catch(() => { throw new Oops(400, 'That address could not be found.'); });
  if (!ips.length || !ips.every((i) => isPublic(i.address))) throw new Oops(400, 'That address is not on the public internet.');
  const pin = ips[0]; return (_h, o, cb) => (o.all ? cb(null, [pin]) : cb(null, pin.address, pin.family));
}
async function fetchFeed(raw, hops = 3) {
  let url; try { url = new URL(String(raw).replace(/^webcals?:/i, 'https:')); } catch { throw new Oops(400, 'That is not a web address.'); }
  if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || (url.port && !['80', '443'].includes(url.port))) throw new Oops(400, 'Use the https address your calendar gives you.');
  const pinned = await publicAddress(url);
  return new Promise((ok, no) => {
    const fail = (m) => no(new Oops(502, m));
    const req = (url.protocol === 'https:' ? https : http).get(url, { lookup: pinned, headers: { 'User-Agent': 'calendar-subscriber', Accept: 'text/calendar' }, signal: AbortSignal.timeout(12_000) }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.destroy(); if (!hops) return fail('That address redirects too many times.'); let next; try { next = new URL(res.headers.location, url).href; } catch { return fail('That address redirects somewhere broken.'); } return fetchFeed(next, hops - 1).then(ok, no); }
      if (res.statusCode !== 200) { res.destroy(); return fail(`The calendar answered with ${res.statusCode}.`); }
      let size = 0; const parts = []; res.on('data', (c) => { size += c.length; if (size > LIMIT.feed) { res.destroy(); fail('That calendar is too large.'); } else parts.push(c); });
      res.on('end', () => { const t = Buffer.concat(parts).toString('utf8'); /^\uFEFF?\s*BEGIN:VCALENDAR/i.test(t) ? ok(t) : fail('That address does not lead to a calendar.'); }); res.on('error', () => fail('The calendar stopped answering.'));
    }); req.on('error', () => fail('The calendar did not answer.'));
  });
}

// ---- the assistant, when a browser may not talk to the AI company itself -------
const AI_HEADERS = new Set(['authorization', 'x-api-key', 'x-goog-api-key', 'anthropic-version', 'content-type']);
/** Passes one request on and the answer back. The key travels through and is not kept or logged. */
async function relay({ url: raw, method, headers, body }) {
  let url; try { url = new URL(String(raw)); } catch { throw new Oops(400, 'That is not a web address.'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !['GET', 'POST'].includes(method)) throw new Oops(400, 'Use an https address for the AI.');
  const send = {}; for (const [k, v] of Object.entries(headers && typeof headers === 'object' ? headers : {})) if (AI_HEADERS.has(k.toLowerCase()) && typeof v === 'string' && !/[^\x20-\x7e]/.test(v)) send[k.toLowerCase()] = v;
  const pinned = await publicAddress(url); const text = method === 'POST' ? String(body ?? '') : ''; if (text) send['content-length'] = Buffer.byteLength(text);
  return new Promise((ok, no) => {
    const fail = (m) => no(new Oops(502, m));
    const req = https.request(url, { method, lookup: pinned, headers: { ...send, accept: 'application/json' }, signal: AbortSignal.timeout(230_000) }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400) { res.destroy(); return fail('That address sends requests somewhere else.'); } // following it would hand the key to another company
      let size = 0; const parts = []; res.on('data', (c) => { size += c.length; if (size > LIMIT.ai) { res.destroy(); fail('That answer was too large.'); } else parts.push(c); });
      res.on('end', () => ok({ status: res.statusCode, body: Buffer.concat(parts).toString('utf8') })); res.on('error', () => fail('The AI stopped answering.'));
    }); req.on('error', () => fail('The AI did not answer.')); req.end(text || undefined);
  });
}
/** Whose connection this is. One home gets a whole block of the newer kind of address, so those count as one. */
export function network(ip) {
  const s = String(ip).split('%')[0]; const four = /^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i.exec(s); if (four) return four[1]; if (isIP(s) !== 6) return s;
  const [a, b] = s.split('::'); const left = a ? a.split(':') : []; const right = b ? b.split(':') : []; const all = s.includes('::') ? [...left, ...Array(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right] : left;
  return `${all.slice(0, 3).map((x) => parseInt(x, 16).toString(16)).join(':')}:${(parseInt(all[3], 16) >> 8).toString(16)}`;
}

/** 1.10.0 is newer than 1.9.3. */
export const newer = (a, b) => { const [x, y] = [a, b].map((v) => String(v).split('.').map(Number)); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; };
async function latestVersion() { const r = await fetch(`https://raw.githubusercontent.com/${REPO}/main/package.json`, { signal: AbortSignal.timeout(6000) }); const v = r.ok && (await r.json()).version; if (typeof v !== 'string' || !/^\d+\.\d+\.\d+$/.test(v)) throw new Error('no version'); return v; }

// ---- installing an update from inside the planner -----------------------------
/** Links that can do one thing: put the newest version of a project online. */
const HOOK = { vercel: /^https:\/\/api\.vercel\.com\/v1\/integrations\/deploy\/prj_\w+\/\w+$/, render: /^https:\/\/api\.render\.com\/deploy\/srv-[\w-]+\?key=[\w-]+$/ };
const GITHUB_KEY = /^github_pat_\w{20,}$/; const WORKFLOW = 'update-planner.yml';
/** Kept encrypted with the planner's password, so a copy of the database alone is no use to anybody. */
async function seal(text, pass) { const salt = randomBytes(16); const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', await scrypt(pass, salt, 32, SOPT), iv); const out = Buffer.concat([c.update(text, 'utf8'), c.final()]); return [salt, iv, c.getAuthTag(), out].map((x) => x.toString('base64url')).join('.'); }
async function unseal(sealed, pass) { try { const [salt, iv, tag, body] = sealed.split('.').map((x) => Buffer.from(x, 'base64url')); const d = createDecipheriv('aes-256-gcm', await scrypt(pass, salt, 32, SOPT), iv); d.setAuthTag(tag); return Buffer.concat([d.update(body), d.final()]).toString('utf8'); } catch { return null; } } // a new password makes the old key unreadable: ask for it again
async function github(ask, path, key, body) {
  let r; try { r = await ask(`https://api.github.com${path}`, { method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15_000), headers: { authorization: `Bearer ${key}`, accept: 'application/vnd.github+json', 'user-agent': 'saal-planner', ...(body ? { 'content-type': 'application/json' } : {}) }, body: body && JSON.stringify(body) }); } catch { throw new Oops(502, 'GitHub did not answer. Try again in a minute.'); }
  if (r.status === 401) throw new Oops(400, 'GitHub did not accept that key. It may have expired. Make a new one and paste it here.');
  if (r.status === 403) throw new Oops(400, 'That key is not allowed to start the updater. Make a new one with the link, and choose your planner’s copy.');
  if (r.status === 404) throw new Oops(400, 'The updater was not found. Either it is not in your copy yet, which is step 1, or the key was made for another repository.');
  if (!r.ok) throw new Oops(502, 'GitHub could not start the update. Try again in a minute.');
}

/** Which of the records somebody sent should be kept. Changes nothing itself, so both databases can share it. */
function merge(docs, { have, n, bytes, seq }) {
  const fix = []; const bad = []; const saves = new Map(); const cap = Date.now() + 10 * 60_000;
  for (const x of docs) {
    const d = x?.d; if (!COLS.has(x?.c) || !d || typeof d !== 'object' || typeof d.id !== 'string' || !d.id || d.id.length > 200 || d.id.includes('\0') || !Number.isFinite(d.u)) { bad.push(`${x?.c}/${d?.id}`.slice(0, 260)); continue; }
    const ts = Math.min(Math.floor(d.u), cap); const body = JSON.stringify({ ...d, u: ts }); if (Buffer.byteLength(body) > LIMIT.doc) { bad.push(`${x.c}/${d.id}`); continue; }
    const key = `${x.c}/${d.id}`; const cur = have.get(key); if (cur && cur.u >= ts) { if (cur.body !== body) fix.push({ c: x.c, d: JSON.parse(cur.body) }); continue; } // the newer copy wins, and the sender is told what it is
    if (ts !== d.u) fix.push({ c: x.c, d: JSON.parse(body) });
    if (!cur && ++n > LIMIT.docs) throw new Oops(413, 'This account is full.'); bytes += body.length - (cur ? cur.body.length : 0); if (bytes > LIMIT.bytes) throw new Oops(413, 'This account is full.');
    have.set(key, { u: ts, body }); saves.set(key, { col: x.c, id: d.id, u: ts, seq: ++seq, body });
  }
  return { fix, bad, seq, saves: [...saves.values()] };
}

/**
 * store: where things are kept (sqlite.mjs or postgres.mjs).
 * owner: when set, this is one person's planner behind this password, and nothing opens without it.
 * problem: 'database' or 'password' when the set-up is not finished, so the planner can say what is missing.
 */
export function createCore({ store, signup = 'first', code = '', owner = '', problem = null, version = '0.0.0', repo = null, host = 'own', latest = latestVersion, hook = '', ask = fetch }) {
  if (!problem && owner && owner.length < 8) problem = 'password';
  const tries = new Map(); const count = (key, ms) => { const t = Date.now(); if (tries.size > 5000) for (const [k, v] of tries) if (v.until < t) tries.delete(k); const v = tries.get(key); if (!v || v.until < t) { const f = { n: 1, until: t + ms }; tries.set(key, f); return f; } v.n++; return v; };
  const over = (v, max) => { if (v.n > max) throw new Oops(429, `Too many tries. Wait ${Math.max(1, Math.ceil((v.until - Date.now()) / 60_000))} minutes and try again.`); };
  const limit = (key, max, mins) => over(count(key, mins * 60_000), max);
  // Password guesses are counted in the database when there can be more than one copy of this server.
  const guess = async (key, max, mins) => over(store.hit ? await store.hit(sha(key), mins * 60_000) : count(key, mins * 60_000), max);
  const forgive = async (key) => { tries.delete(key); await store.forgive?.(sha(key)); }; // a right password is not a guess
  let owning = null; // makes the owner's account match the password in the settings; a new password signs every device out
  const ready = () => { if (!owner) return null; owning ??= (async () => { const u = await store.user(OWNER); if (!u) await store.addUser(OWNER, await hashPass(owner)); else if (!(await checkPass(owner, u.pass))) { await store.setPass(u.id, await hashPass(owner)); await store.dropSessions(u.id); } })().catch((e) => { owning = null; throw e; }); return owning; };
  const tokenOf = (r) => /(?:^|;\s*)saal=([\w-]{43})(?:;|$)/.exec(r.headers.cookie ?? '')?.[1];
  const who = async (r) => { const t = tokenOf(r); if (t) await ready(); const u = t && (await store.session(sha(t), Date.now())); if (!u || (owner && u.name !== OWNER)) throw new Oops(401, 'Please sign in again.'); return u; };
  const cookie = (r, value, age) => `saal=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${r.https ? '; Secure' : ''}`;
  // A device that has signed in before carries a mark that only this server can make, and that a new password cancels. Strangers guessing cannot lock it out.
  const mac = (u, id) => createHmac('sha256', u.pass).update(id).digest('base64url');
  const deviceOf = (r, u) => { const m = /(?:^|;\s*)saal-device=([\w-]{22})\.([\w-]{43})(?:;|$)/.exec(r.headers.cookie ?? ''); return u && m && same(m[2], mac(u, m[1])) ? m[1] : null; };
  const remember = (r, u) => { const id = deviceOf(r, u) ?? randomBytes(16).toString('base64url'); return `saal-device=${id}.${mac(u, id)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${DEVICE_DAYS * 86400}${r.https ? '; Secure' : ''}`; };
  const signIn = async (r, u) => { const t = randomBytes(32).toString('base64url'); await store.addSession(sha(t), u.id, Date.now() + SESSION_DAYS * DAY); r.out['Set-Cookie'] = [cookie(r, t, SESSION_DAYS * 86400), remember(r, u)]; return { user: u.name }; };
  const canSignUp = async () => (owner ? 'closed' : code ? 'code' : signup === 'open' || (signup === 'first' && (await store.count()) === 0) ? 'open' : 'closed');
  const readJson = async (r, max = 4096) => {
    if (!/^application\/json\b/.test(r.headers['content-type'] ?? '')) throw new Oops(415, 'Send JSON.');
    let size = 0; const parts = []; for await (const c of r.body ?? []) { size += c.length; if (size > max) throw new Oops(413, 'That is too much to send at once.'); parts.push(c); }
    try { const j = JSON.parse(Buffer.concat(parts).toString('utf8')); if (j && typeof j === 'object' && !Array.isArray(j)) return j; } catch { /* falls through */ } throw new Oops(400, 'That request could not be read.');
  };
  const right = async (u, pass) => { const p = String(pass ?? '').slice(0, 200); return owner ? same(p, owner) : checkPass(p, u?.pass ?? DUMMY); };
  let retry = 0;
  const kindOf = (key) => (HOOK.vercel.test(key) ? 'vercel' : HOOK.render.test(key) ? 'render' : GITHUB_KEY.test(key) ? 'github' : null);
  /** The key that installs updates: from the hosting settings, or the one pasted into the planner. */
  const updater = async () => { if (!owner) return null; const kept = await store.meta('updater'); const key = kindOf(hook) ? hook : kept ? await unseal(kept, owner) : null; const kind = key && kindOf(key); return kind ? { key, kind } : null; };
  const copy = () => { if (!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Oops(400, 'This planner does not know its copy on GitHub.'); return `/repos/${repo}/actions/workflows/${WORKFLOW}`; };
  const api = {
    'GET /api/info': async (r) => { if (problem) return { saal: 1, signup: 'closed', user: null, locked: true, problem, host }; let user = null; try { const u = await who(r); user = u.name; if (!deviceOf(r, u)) r.out['Set-Cookie'] = [remember(r, u)]; } catch (e) { if (!(e instanceof Oops)) throw e; } return { saal: 1, signup: await canSignUp(), user, locked: !!owner }; },
    'POST /api/signup': async (r) => {
      const b = await readJson(r); await guess(`up:${network(r.ip)}`, 10, 60); const mode = await canSignUp(); if (mode === 'closed') throw new Oops(403, 'New accounts are closed here. Ask whoever runs this planner.');
      if (mode === 'code' && !(typeof b.code === 'string' && same(b.code, code))) throw new Oops(403, 'That invite code is not right.');
      const name = checkName(b.name); const pass = await hashPass(checkNew(b.pass)); if ((await canSignUp()) === 'closed') throw new Oops(403, 'New accounts are closed here.'); if (await store.user(name)) throw new Oops(409, 'That name is taken.');
      await store.addUser(name, pass); return signIn(r, await store.user(name));
    },
    'POST /api/login': async (r) => {
      const b = await readJson(r); const name = owner ? OWNER : String(b.name ?? '').slice(0, 64); const key = name.toLowerCase(); const from = network(r.ip); await ready(); const u = await store.user(name); const device = deviceOf(r, u);
      if (device) await guess(`dev:${device}`, 10, 15); else { await guess(`ip:${from}`, 30, 15); await guess(`in:${from}:${key}`, 8, 15); await guess(`name:${key}`, 200, 15); }
      const ok = await right(u, b.pass); if (!u || !ok) throw new Oops(401, owner ? 'That password is not right.' : 'That name and password do not match.');
      await forgive(device ? `dev:${device}` : `in:${from}:${key}`); return signIn(r, u);
    },
    'POST /api/logout': async (r) => { const t = tokenOf(r); if (t) await store.dropSession(sha(t)); r.out['Set-Cookie'] = cookie(r, '', 0); return { ok: 1 }; },
    'POST /api/password': async (r) => { const u = await who(r); if (owner) throw new Oops(403, 'Change PLANNER_PASSWORD where this planner is hosted instead.'); const b = await readJson(r); await guess(`pw:${u.id}`, 8, 15); if (!(await right(u, b.old))) throw new Oops(403, 'Your current password is not right.'); await store.setPass(u.id, await hashPass(checkNew(b.pass))); await store.dropSessions(u.id); return signIn(r, await store.user(u.name)); },
    'POST /api/delete-account': async (r) => { const u = await who(r); const b = await readJson(r); await guess(`pw:${u.id}`, 8, 15); if (!(await right(u, b.pass))) throw new Oops(403, 'That password is not right.'); await store.dropUser(u.id); owning = null; r.out['Set-Cookie'] = cookie(r, '', 0); return { ok: 1 }; },
    'POST /api/sync': async (r) => {
      const u = await who(r); limit(`sy:${u.id}`, 600, 5); const b = await readJson(r, LIMIT.body);
      // A tab left open from another person's session must never write into this one.
      if (typeof b.user === 'string' && b.user.toLowerCase() !== u.name.toLowerCase()) throw new Oops(409, 'Somebody else is signed in now.');
      const docs = Array.isArray(b.docs) ? b.docs : []; const cursor = Number.isSafeInteger(b.cursor) && b.cursor >= 0 ? b.cursor : 0; if (docs.length > 5000) throw new Oops(413, 'Send fewer records at once.');
      const { fix, bad, rows, more } = await store.exchange(u.id, docs.filter((x) => typeof x?.c === 'string' && typeof x?.d?.id === 'string' && !x.d.id.includes('\0')).map((x) => [x.c, x.d.id]), cursor, (state) => merge(docs, state));
      return { fix, bad, cursor: rows.length ? rows.at(-1).seq : cursor, more, docs: rows.map((x) => ({ c: x.col, d: JSON.parse(x.body) })) };
    },
    'POST /api/feed': async (r) => { const u = await who(r); const b = await readJson(r); limit(`fd:${u.id}`, 60, 10); return { text: await fetchFeed(b.url) }; },
    'POST /api/ai': async (r) => { const u = await who(r); limit(`ai:${u.id}`, 200, 10); return relay(await readJson(r, LIMIT.body)); },
    /** Looks at GitHub a few times a day at most, and remembers the answer. Nothing about the owner is sent. */
    'GET /api/update': async (r) => {
      if (owner) await who(r); let seen = JSON.parse((await store.meta('update')) ?? 'null'); const now = Date.now(); const asked = r.query.has('now'); if (asked) limit(`ud:${r.ip}`, 6, 60);
      if (asked || !seen || now - seen.at > CHECK_HOURS * 3_600_000) if (asked || now > retry) try { seen = { at: now, latest: await latest() }; await store.setMeta('update', JSON.stringify(seen)); } catch { retry = now + 3_600_000; if (asked) throw new Oops(502, 'GitHub did not answer. Try again later.'); }
      return { version, latest: seen?.latest ?? null, at: seen?.at ?? null, newer: !!seen && newer(seen.latest, version), host, repo, press: !!(await updater()) };
    },
    /** Installs the newest version: rebuilds from the project, or starts the updater in the owner's copy. */
    'POST /api/update': async (r) => {
      await who(r); await readJson(r); const u = await updater(); if (!u) throw new Oops(400, 'Set up one-press updates first.'); limit('install', 6, 30);
      if (u.kind === 'github') await github(ask, `${copy()}/dispatches`, u.key, { ref: 'main' });
      else { let ok = false; try { ok = (await ask(u.key, { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15_000) })).ok; } catch { /* said below */ } if (!ok) throw new Oops(502, `${u.kind === 'vercel' ? 'Vercel' : 'Render'} did not accept the update link. Make a new one and paste it here.`); }
      return { ok: 1 };
    },
    /** Keeps the key, or forgets it when it is empty. It is never sent back to any browser. */
    'POST /api/updater': async (r) => {
      await who(r); if (!owner) throw new Oops(403, 'One-press updates need a planner with a password.'); const key = String((await readJson(r)).key ?? '').trim(); limit('updater', 20, 30); if (!key) { await store.setMeta('updater', ''); return { ok: 1 }; }
      const kind = kindOf(key); if (!kind) throw new Oops(400, 'That does not look right. Copy the whole thing and paste it again.');
      if (kind === 'github') await github(ask, copy(), key); else if (kind !== host) throw new Oops(400, `That link is for ${kind === 'vercel' ? 'Vercel' : 'Render'}, and this planner is not there.`); else if (kind === 'vercel' && repo?.toLowerCase() !== REPO.toLowerCase()) throw new Oops(400, 'That link would only build your copy again as it is. Use a GitHub key, as in the steps.');
      await store.setMeta('updater', await seal(key, owner)); return { ok: 1 };
    },
  };
  /** r: { method, path, query, headers, hosts, https, ip, body } → { status, headers, json } */
  return async function handle(r) {
    r.out = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
    try {
      const fn = api[`${r.method} ${r.path}`]; if (!fn) throw new Oops(404, 'Not found.'); if (problem && r.path !== '/api/info') throw new Oops(503, 'This planner is not set up yet.');
      if (r.method === 'POST' && r.headers.origin) { let h; try { h = new URL(r.headers.origin).host; } catch { h = ''; } if (!r.hosts.includes(h)) throw new Oops(403, 'That request came from another site.'); }
      const json = await fn(r); return { status: 200, headers: r.out, json };
    } catch (e) {
      const known = e instanceof Oops; if (!known) console.error(new Date().toISOString(), r.method, r.path, e);
      return { status: known ? e.status : 500, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, json: { error: known ? e.message : 'Something went wrong on the server.' } };
    }
  };
}

// @vitest-environment node
// One owner, one password, on both databases. Postgres runs only when TEST_DATABASE_URL points at an empty test database.
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module
import { createCore, network, newer } from '../server/core.mjs';
// @ts-expect-error plain JS module
import { postgresStore } from '../server/postgres.mjs';
// @ts-expect-error plain JS module
import { openDb, sqliteStore } from '../server/sqlite.mjs';

type Reply = { status: number; headers: Record<string, string>; json: any };
type Handle = (r: object) => Promise<Reply>;
const call = (h: Handle, path: string, body?: unknown, cookie = '', more = {}) => { const [p, s = ''] = path.split('?'); return h({ method: body === undefined ? 'GET' : 'POST', path: `/api/${p}`, query: new URLSearchParams(s), headers: { 'content-type': 'application/json', cookie }, hosts: ['me.example'], https: true, ip: '1.1.1.1', body: body === undefined ? null : [Buffer.from(JSON.stringify(body))], ...more }); };
const jar = (r: Reply) => [r.headers['Set-Cookie']].flat().map((x) => x.split(';')[0]).join('; '); const doc = (id: string, u: number, x = {}) => ({ c: 'notes', d: { id, u, ...x } });
const url = process.env.TEST_DATABASE_URL; let pool: pg.Pool | undefined; let lite: DatabaseSync | undefined;
beforeAll(() => { if (url) pool = new pg.Pool({ connectionString: url, max: 4 }); }); afterAll(async () => { await pool?.end(); lite?.close(); });

for (const [kind, on] of [['sqlite', true], ['postgres', !!url]] as const) describe.runIf(on)(`one owner on ${kind}`, () => {
  let store: any; const PASS = 'mango season 27'; let asked = 0;
  const open = (more = {}): Handle => createCore({ store, owner: PASS, version: '1.0.0', latest: async () => { asked++; return '1.10.0'; }, ...more });
  beforeAll(async () => { if (kind === 'sqlite') { lite = openDb(mkdtempSync(join(tmpdir(), 'saal-o-'))); store = sqliteStore(lite); } else { await pool!.query('DROP TABLE IF EXISTS docs, sessions, tries, meta, users'); store = postgresStore(pool!); } });
  it('opens for the password and nothing else', async () => {
    const h = open(); expect((await call(h, 'info')).json).toEqual({ saal: 1, signup: 'closed', user: null, locked: true });
    for (const p of ['sync', 'feed', 'password', 'delete-account']) expect((await call(h, p, {})).status).toBe(401);
    expect((await call(h, 'update')).status).toBe(401); expect((await call(h, 'signup', { name: 'eve', pass: 'long enough' })).status).toBe(403);
    expect((await call(h, 'login', { pass: 'mango season 28' })).status).toBe(401); expect((await call(h, 'login', { pass: '' })).status).toBe(401); expect((await call(h, 'login', {})).status).toBe(401);
    const r = await call(h, 'login', { pass: PASS }); expect(r.status).toBe(200); expect([r.headers['Set-Cookie']].flat()).toHaveLength(2); for (const x of [r.headers['Set-Cookie']].flat()) expect(x).toMatch(/HttpOnly; SameSite=Strict; Max-Age=\d+; Secure/); expect((await call(h, 'info', undefined, jar(r))).json.user).toBe('owner');
  });
  it('keeps two devices in step, newest wins', async () => {
    const h = open(); const a = jar(await call(h, 'login', { pass: PASS })); const b = jar(await call(h, 'login', { pass: PASS }));
    const r1 = (await call(h, 'sync', { user: 'owner', cursor: 0, docs: [doc('n1', 100, { title: 'नमस्ते ₹' }), doc('n2', 100), doc('n1', 90)] }, a)).json; expect(r1.docs.map((x: any) => x.d.id)).toEqual(['n1', 'n2']);
    const r2 = (await call(h, 'sync', { cursor: 0 }, b)).json; expect(r2.docs[0].d.title).toBe('नमस्ते ₹'); expect(r2.more).toBe(false);
    const old = (await call(h, 'sync', { cursor: r2.cursor, docs: [doc('n1', 50, { title: 'old' })] }, b)).json; expect(old.fix[0].d.title).toBe('नमस्ते ₹'); expect(old.docs).toHaveLength(0);
    expect((await call(h, 'sync', { cursor: r2.cursor, docs: [doc('n1', 200, { title: 'new' })] }, b)).json.docs[0].d.title).toBe('new'); expect((await call(h, 'sync', { cursor: r1.cursor }, a)).json.docs).toHaveLength(1);
    expect((await call(h, 'sync', { cursor: 0, docs: [{ c: 'nope', d: { id: 'x', u: 1 } }, doc('a\0b', 1), null, doc('big', 1, { t: 'x'.repeat(600_000) })] }, a)).json.bad).toHaveLength(4);
    expect((await call(h, 'sync', { user: 'someone', cursor: 0 }, a)).status).toBe(409);
  });
  it('loses nothing when devices send at the same moment', async () => {
    const h = open(); const c = jar(await call(h, 'login', { pass: PASS })); const from = (await call(h, 'sync', { cursor: 0 }, c)).json.cursor;
    const got = await Promise.all(Array.from({ length: 12 }, (_, i) => call(h, 'sync', { cursor: from, docs: Array.from({ length: 20 }, (_, k) => doc(`p${i}-${k}`, 1000)) }, c))); expect(got.every((r) => r.status === 200)).toBe(true);
    expect((await call(h, 'sync', { cursor: from }, c)).json.docs).toHaveLength(240);
  });
  it('sends a large planner in pieces that fit', async () => {
    const h = open(); const c = jar(await call(h, 'login', { pass: PASS })); let cur = (await call(h, 'sync', { cursor: 0 }, c)).json.cursor; const start = cur; for (let i = 0; i < 4; i++) await call(h, 'sync', { cursor: 1e9, docs: Array.from({ length: 5 }, (_, k) => doc(`l${i}-${k}`, 1000, { t: 'y'.repeat(400_000) })) }, c);
    cur = start; let n = 0; let trips = 0; for (;;) { const r = (await call(h, 'sync', { cursor: cur }, c)).json; expect(JSON.stringify(r).length).toBeLessThan(4_400_000); n += r.docs.length; cur = r.cursor; trips++; if (!r.more) break; } expect(n).toBe(20); expect(trips).toBeGreaterThan(2);
  });
  it('asks GitHub once in six hours, or when told to', async () => {
    const h = open({ host: 'vercel', repo: 'mira/planner' }); const c = jar(await call(h, 'login', { pass: PASS })); asked = 0; const r = (await call(h, 'update', undefined, c)).json; expect(r).toMatchObject({ version: '1.0.0', latest: '1.10.0', newer: true, host: 'vercel', repo: 'mira/planner' });
    await call(h, 'update', undefined, c); await call(open(), 'update', undefined, c); expect(asked).toBe(1); await call(h, 'update?now=1', undefined, c); expect(asked).toBe(2);
    await store.setMeta('update', JSON.stringify({ at: Date.now() - 7 * 3_600_000, latest: '1.0.0' })); expect((await call(h, 'update', undefined, c)).json.newer).toBe(true); expect(asked).toBe(3);
    await store.setMeta('update', JSON.stringify({ at: 0, latest: '1.0.0' })); const down = open({ latest: async () => { throw new Error('down'); } }); expect((await call(down, 'update', undefined, c)).json.newer).toBe(false); expect((await call(down, 'update?now=1', undefined, c)).status).toBe(502);
  });
  it('a new password in the settings signs every device out, and keeps the planner', async () => {
    const c = jar(await call(open(), 'login', { pass: PASS })); const h = open({ owner: 'another one 27' }); expect((await call(h, 'sync', { cursor: 0 }, c)).status).toBe(401); expect((await call(h, 'login', { pass: PASS })).status).toBe(401);
    const n = jar(await call(h, 'login', { pass: 'another one 27' })); expect((await call(h, 'sync', { cursor: 0 }, n)).json.docs.length).toBeGreaterThan(5); expect((await call(h, 'password', { old: 'another one 27', pass: 'whatever 123' }, n)).status).toBe(403);
  });
  it('erases the server copy with the password, and starts clean', async () => {
    const h = open(); const c = jar(await call(h, 'login', { pass: PASS })); expect((await call(h, 'delete-account', { pass: 'wrong' }, c)).status).toBe(403); expect((await call(h, 'delete-account', { pass: PASS }, c)).status).toBe(200); expect((await call(h, 'sync', { cursor: 0 }, c)).status).toBe(401);
    const n = jar(await call(h, 'login', { pass: PASS })); expect((await call(h, 'sync', { cursor: 0 }, n)).json.docs).toHaveLength(0);
  });
  it('refuses other sites, and stops guessing', async () => {
    const h = open(); expect((await call(h, 'login', { pass: PASS }, '', { headers: { 'content-type': 'application/json', origin: 'https://evil.example' } })).status).toBe(403);
    const codes = []; for (let i = 0; i < 10; i++) codes.push((await call(kind === 'postgres' ? open() : h, 'login', { pass: 'nope' }, '', { ip: '9.9.9.9' })).status); expect(codes[0]).toBe(401); expect(codes.at(-1)).toBe(429);
  }, 20_000);
  it('strangers guessing cannot lock out a device that has signed in before', async () => {
    const h = open(); const ip = { ip: '7.7.7.7' }; const mark = jar(await call(h, 'login', { pass: PASS }, '', ip)).split('; ').find((x) => x.startsWith('saal-device='))!; const codes = new Set<number>();
    for (let i = 0; i < 230; i++) codes.add((await call(h, 'login', { pass: `guess ${i}` }, '', { ip: `20.0.${i >> 2}.1` })).status); expect([...codes].sort()).toEqual([401, 429]);
    expect((await call(h, 'login', { pass: PASS }, '', { ip: '8.8.4.4' })).status).toBe(429); expect((await call(h, 'login', { pass: PASS }, mark, ip)).status).toBe(200); // same flood, but this device is known
    const [id, sig] = mark.split('=')[1].split('.'); expect((await call(h, 'login', { pass: PASS }, `saal-device=${'A'.repeat(22)}.${sig}`, ip)).status).toBe(429); expect((await call(h, 'login', { pass: PASS }, `saal-device=${id}.${'A'.repeat(43)}`, ip)).status).toBe(429); // a made-up mark is worth nothing
    const own = []; for (let i = 0; i < 12; i++) own.push((await call(h, 'login', { pass: 'nope' }, mark, ip)).status); expect(own[0]).toBe(401); expect(own.at(-1)).toBe(429); // and a stolen one still gets only ten guesses
  }, 30_000);
  it('gives a device that was signed in before this version its mark', async () => { const h = open(); await store.forgive?.('x'); const s = await store.user('owner'); const { createHash } = await import('node:crypto'); await store.addSession(createHash('sha256').update('t'.repeat(43)).digest('hex'), s.id, Date.now() + 60_000); const r = await call(h, 'info', undefined, `saal=${'t'.repeat(43)}`); expect(r.json.user).toBe('owner'); expect(jar(r)).toMatch(/^saal-device=/); expect((await call(h, 'info', undefined, `saal=${'t'.repeat(43)}; ${jar(r)}`)).headers['Set-Cookie']).toBeUndefined(); });
  it('installs an update with one press, and only with a key that can do nothing else', async () => {
    const s = await store.user('owner'); const { createHash } = await import('node:crypto'); await store.addSession(createHash('sha256').update('u'.repeat(43)).digest('hex'), s.id, Date.now() + 60_000); const c = `saal=${'u'.repeat(43)}`; const sent: { url: string; method?: string; auth?: string; body?: string }[] = []; let status = 200;
    const ask = async (url: string, o: any) => { sent.push({ url, method: o.method, auth: o.headers?.authorization, body: o.body }); return new Response(status === 204 ? null : '{}', { status }); }; const KEY = `github_pat_${'a'.repeat(40)}`; const V = 'https://api.vercel.com/v1/integrations/deploy/prj_abc123/Zz9'; const R = 'https://api.render.com/deploy/srv-abc?key=k-1';
    const h = open({ host: 'vercel', repo: 'mira/planner', ask }); const press = async (x: Handle) => (await call(x, 'update', undefined, c)).json.press;
    expect((await call(h, 'updater', { key: KEY })).status).toBe(401); expect((await call(h, 'update', {})).status).toBe(401); expect((await call(h, 'update', {}, c)).status).toBe(400); expect(await press(h)).toBe(false);
    for (const key of ['https://evil.example/deploy', 'https://api.vercel.com.evil.example/v1/integrations/deploy/prj_a/b', 'https://api.vercel.com/v1/integrations/deploy/prj_a/b/../../x', 'http://api.vercel.com/v1/integrations/deploy/prj_a/b', 'ghp_classic000000000000000000', 'x']) expect((await call(h, 'updater', { key }, c)).status, key).toBe(400); expect(sent).toHaveLength(0);
    expect((await call(h, 'updater', { key: V }, c)).json.error).toMatch(/only build your copy again/); expect((await call(h, 'updater', { key: R }, c)).json.error).toMatch(/for Render/);
    for (const [code, say] of [[401, /expired/], [403, /not allowed/], [404, /step 1/]] as const) { status = code; expect((await call(h, 'updater', { key: KEY }, c)).json.error).toMatch(say); } expect(await press(h)).toBe(false);
    status = 200; expect((await call(h, 'updater', { key: ` ${KEY} ` }, c)).status).toBe(200); expect(await press(h)).toBe(true); expect(JSON.stringify((await call(h, 'update', undefined, c)).json)).not.toContain('github_pat'); expect(await store.meta('updater')).not.toContain('github_pat');
    status = 204; expect((await call(h, 'update', {}, c)).status).toBe(200); expect(sent.at(-1)).toEqual({ url: 'https://api.github.com/repos/mira/planner/actions/workflows/update-planner.yml/dispatches', method: 'POST', auth: `Bearer ${KEY}`, body: '{"ref":"main"}' });
    const own = open({ host: 'vercel', repo: 'NeilPillayBusiness/saal-planner', ask }); status = 201; expect((await call(own, 'updater', { key: V }, c)).status).toBe(200); expect((await call(own, 'update', {}, c)).status).toBe(200); expect(sent.at(-1)).toMatchObject({ url: V, method: 'POST' }); expect(sent.at(-1)!.auth).toBeUndefined();
    status = 404; expect((await call(own, 'update', {}, c)).status).toBe(502); expect((await call(own, 'updater', { key: '' }, c)).status).toBe(200); expect(await press(own)).toBe(false);
    status = 201; expect(await press(open({ host: 'render', hook: R, ask }))).toBe(true); expect(await press(open({ host: 'render', hook: 'https://evil.example/x', ask }))).toBe(false); // from the hosting settings
    for (let i = 0; i < 9; i++) status = (await call(open({ host: 'render', hook: R, ask }), 'update', {}, c)).status; expect(status).toBe(200); const one = open({ host: 'render', hook: R, ask }); status = 201; const codes = []; for (let i = 0; i < 8; i++) codes.push((await call(one, 'update', {}, c)).status); expect(codes.at(-1)).toBe(429);
  }, 30_000);
  it('passes AI requests on only for the owner, and only to public https addresses', async () => {
    const h = open(); expect((await call(h, 'ai', { url: 'https://api.openai.com/v1/models', method: 'GET' })).status).toBe(401); const s = await store.user('owner'); const { createHash } = await import('node:crypto'); await store.addSession(createHash('sha256').update('r'.repeat(43)).digest('hex'), s.id, Date.now() + 60_000); const c = `saal=${'r'.repeat(43)}`;
    for (const url of ['http://api.openai.com/v1', 'https://127.0.0.1/v1', 'https://169.254.169.254/latest', 'https://[::1]/', 'https://localhost/v1', 'https://user:pw@example.com/', 'https://example.com:8443/', 'file:///etc/passwd', 'nonsense', undefined]) expect((await call(h, 'ai', { url, method: 'GET' }, c)).status, String(url)).toBe(400);
    expect((await call(h, 'ai', { url: 'https://example.com/', method: 'DELETE' }, c)).status).toBe(400);
  });
});
describe('before it is set up', () => {
  it('says what is missing and answers nothing else', async () => { for (const problem of ['database', 'password']) { const h = createCore({ store: null, problem }) as Handle; expect((await call(h, 'info')).json.problem).toBe(problem); expect((await call(h, 'login', { pass: '' })).status).toBe(503); } expect((await call(createCore({ store: null, owner: 'short' }), 'info')).json.problem).toBe('password'); });
  it('counts one home as one visitor', () => { expect(network('::ffff:1.2.3.4')).toBe('1.2.3.4'); expect(network('2001:db8:1:2203::5')).toBe(network('2001:db8:1:22ff:aaaa::9')); expect(network('2001:db8:1:2203::5')).not.toBe(network('2001:db8:1:3303::5')); expect(network('2001:db8::1')).toBe(network('2001:0db8:0:0:9::2')); expect(network('?')).toBe('?'); });
  it('compares versions as numbers', () => { expect(newer('1.10.0', '1.9.3')).toBe(true); expect(newer('1.0.0', '1.0.0')).toBe(false); expect(newer('1.0.0', '2.0.0')).toBe(false); });
});

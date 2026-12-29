// @vitest-environment node
// One owner, one password, on both databases. Postgres runs only when TEST_DATABASE_URL points at an empty test database.
import { DatabaseSync } from 'node:sqlite';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module
import { createCore, newer } from '../server/core.mjs';
// @ts-expect-error plain JS module
import { postgresStore } from '../server/postgres.mjs';
// @ts-expect-error plain JS module
import { openDb, sqliteStore } from '../server/sqlite.mjs';

type Reply = { status: number; headers: Record<string, string>; json: any };
type Handle = (r: object) => Promise<Reply>;
const call = (h: Handle, path: string, body?: unknown, cookie = '', more = {}) => { const [p, s = ''] = path.split('?'); return h({ method: body === undefined ? 'GET' : 'POST', path: `/api/${p}`, query: new URLSearchParams(s), headers: { 'content-type': 'application/json', cookie }, hosts: ['me.example'], https: true, ip: '1.1.1.1', body: body === undefined ? null : [Buffer.from(JSON.stringify(body))], ...more }); };
const jar = (r: Reply) => r.headers['Set-Cookie'].split(';')[0]; const doc = (id: string, u: number, x = {}) => ({ c: 'notes', d: { id, u, ...x } });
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
    const r = await call(h, 'login', { pass: PASS }); expect(r.status).toBe(200); expect(r.headers['Set-Cookie']).toMatch(/HttpOnly; SameSite=Strict; Max-Age=\d+; Secure/); expect((await call(h, 'info', undefined, jar(r))).json.user).toBe('owner');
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
  it('asks GitHub once in 15 days, or when told to', async () => {
    const h = open({ host: 'vercel', repo: 'mira/planner' }); const c = jar(await call(h, 'login', { pass: PASS })); asked = 0; const r = (await call(h, 'update', undefined, c)).json; expect(r).toMatchObject({ version: '1.0.0', latest: '1.10.0', newer: true, host: 'vercel', repo: 'mira/planner' });
    await call(h, 'update', undefined, c); await call(open(), 'update', undefined, c); expect(asked).toBe(1); await call(h, 'update?now=1', undefined, c); expect(asked).toBe(2);
    await store.setMeta('update', JSON.stringify({ at: Date.now() - 16 * 86_400_000, latest: '1.0.0' })); expect((await call(h, 'update', undefined, c)).json.newer).toBe(true); expect(asked).toBe(3);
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
});
describe('before it is set up', () => {
  it('says what is missing and answers nothing else', async () => { for (const problem of ['database', 'password']) { const h = createCore({ store: null, problem }) as Handle; expect((await call(h, 'info')).json.problem).toBe(problem); expect((await call(h, 'login', { pass: '' })).status).toBe(503); } expect((await call(createCore({ store: null, owner: 'short' }), 'info')).json.problem).toBe('password'); });
  it('compares versions as numbers', () => { expect(newer('1.10.0', '1.9.3')).toBe(true); expect(newer('1.0.0', '1.0.0')).toBe(false); expect(newer('1.0.0', '2.0.0')).toBe(false); });
});

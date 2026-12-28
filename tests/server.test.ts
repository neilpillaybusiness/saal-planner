// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { type AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { request } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
// @ts-expect-error plain JS module
import { createApp, isPublic } from '../server/server.mjs';

const dir = mkdtempSync(join(tmpdir(), 'saal-')); const servers: { close: () => void; closeAllConnections: () => void }[] = [];
async function boot(opts = {}) { const d = mkdtempSync(join(dir, 'd')); mkdirSync(join(d, 'dist/assets'), { recursive: true }); writeFileSync(join(d, 'dist/index.html'), '<h1>hi</h1>'); writeFileSync(join(d, 'secret.txt'), 'no'); const { server } = createApp({ dataDir: join(d, 'data'), dist: join(d, 'dist'), ...opts }); servers.push(server); await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); return `http://127.0.0.1:${(server.address() as AddressInfo).port}`; }
const post = (url: string, body: unknown, cookie = '', extra: Record<string, string> = {}) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', cookie, ...extra }, body: typeof body === 'string' ? body : JSON.stringify(body) });
const jar = (r: Response) => r.headers.get('set-cookie')!.split(';')[0]; const doc = (id: string, u: number, x = {}) => ({ c: 'notes', d: { id, u, ...x } });
let base = '';
beforeAll(async () => { base = await boot({ signup: 'open' }); }); afterAll(() => { servers.forEach((s) => { s.closeAllConnections(); s.close(); }); rmSync(dir, { recursive: true, force: true }); });

describe('accounts', () => {
  it('signs up, signs in, and sets a locked-down cookie', async () => {
    const r = await post(`${base}/api/signup`, { name: 'mira', pass: 'long enough' }); expect(r.status).toBe(200); expect(r.headers.get('set-cookie')).toMatch(/HttpOnly; SameSite=Strict/);
    expect((await post(`${base}/api/login`, { name: 'MIRA', pass: 'long enough' })).status).toBe(200); expect((await post(`${base}/api/login`, { name: 'mira', pass: 'wrong one' })).status).toBe(401); expect((await post(`${base}/api/signup`, { name: 'Mira', pass: 'long enough' })).status).toBe(409); expect((await post(`${base}/api/signup`, { name: 'short', pass: 'abc' })).status).toBe(400);
  });
  it('only lets the first person in by default, and honours invite codes', async () => {
    const one = await boot(); expect((await post(`${one}/api/signup`, { name: 'aa', pass: '12345678' })).status).toBe(200); expect((await post(`${one}/api/signup`, { name: 'bb', pass: '12345678' })).status).toBe(403);
    const inv = await boot({ code: 'mango' }); expect((await post(`${inv}/api/signup`, { name: 'aa', pass: '12345678', code: 'no' })).status).toBe(403); expect((await post(`${inv}/api/signup`, { name: 'aa', pass: '12345678', code: 'mango' })).status).toBe(200);
  });
  it('slows down password guessing', async () => { const b = await boot({ signup: 'open' }); const codes = []; for (let i = 0; i < 10; i++) codes.push((await post(`${b}/api/login`, { name: 'x1', pass: 'nope' })).status); expect(codes.at(-1)).toBe(429); }, 20_000); // password hashing is slow on purpose
  it('changing the password ends other sessions', async () => {
    const b = await boot({ signup: 'open' }); const a = jar(await post(`${b}/api/signup`, { name: 'zed', pass: 'password1' })); const other = jar(await post(`${b}/api/login`, { name: 'zed', pass: 'password1' }));
    const c = jar(await post(`${b}/api/password`, { old: 'password1', pass: 'password2' }, a)); expect((await post(`${b}/api/sync`, { cursor: 0 }, other)).status).toBe(401); expect((await post(`${b}/api/sync`, { cursor: 0 }, c)).status).toBe(200);
  });
});
describe('sync', () => {
  it('moves records between devices, newest wins, and keeps people apart', async () => {
    const a = jar(await post(`${base}/api/signup`, { name: 'ann', pass: 'password1' })); const b = jar(await post(`${base}/api/signup`, { name: 'bob', pass: 'password1' }));
    const r1 = await (await post(`${base}/api/sync`, { cursor: 0, docs: [doc('n1', 100, { title: 'one' })] }, a)).json(); expect(r1.docs).toHaveLength(1);
    await post(`${base}/api/sync`, { cursor: 0, docs: [doc('n1', 50, { title: 'older' })] }, a); const again = await (await post(`${base}/api/sync`, { cursor: 0 }, a)).json(); expect(again.docs[0].d.title).toBe('one');
    const next = await (await post(`${base}/api/sync`, { cursor: again.cursor, docs: [doc('n1', 200, { del: 1 })] }, a)).json(); expect(next.docs[0].d.del).toBe(1); expect((await (await post(`${base}/api/sync`, { cursor: next.cursor }, a)).json()).docs).toHaveLength(0);
    expect((await (await post(`${base}/api/sync`, { cursor: 0 }, b)).json()).docs).toHaveLength(0);
  });
  it('refuses the cycle log, unknown collections, junk and signed-out requests, without holding up the good records', async () => {
    const c = jar(await post(`${base}/api/login`, { name: 'bob', pass: 'password1' }));
    for (const docs of [[doc('ok', 1), { c: 'cycles', d: { id: 'x', u: 1 } }], [{ c: 'users', d: { id: 'x', u: 1 } }], [{ c: 'notes', d: { id: 5, u: 1 } }], [null]]) expect((await (await post(`${base}/api/sync`, { cursor: 0, docs }, c)).json()).bad, JSON.stringify(docs)).toHaveLength(1);
    expect((await (await post(`${base}/api/sync`, { cursor: 0 }, c)).json()).docs.map((x: { d: { id: string } }) => x.d.id)).toEqual(['ok']); expect((await post(`${base}/api/sync`, { cursor: 0 })).status).toBe(401); expect((await post(`${base}/api/sync`, '[1', c)).status).toBe(400);
  });
  it('does not let a wrong clock lock a record forever', async () => { const c = jar(await post(`${base}/api/login`, { name: 'bob', pass: 'password1' })); const r = await (await post(`${base}/api/sync`, { cursor: 0, docs: [doc('future', 9e15)] }, c)).json(); expect(r.docs.at(-1).d.u).toBeLessThan(Date.now() + 11 * 60_000); expect(r.fix).toHaveLength(1); });
  it('tells a device with a slow clock which copy won', async () => { const c = jar(await post(`${base}/api/login`, { name: 'bob', pass: 'password1' })); await post(`${base}/api/sync`, { cursor: 0, docs: [doc('slow', 500, { title: 'won' })] }, c); const r = await (await post(`${base}/api/sync`, { cursor: 1e6, docs: [doc('slow', 400, { title: 'lost' })] }, c)).json(); expect(r.fix[0].d.title).toBe('won'); });
  it('refuses a tab that belongs to somebody else', async () => { const c = jar(await post(`${base}/api/login`, { name: 'bob', pass: 'password1' })); expect((await post(`${base}/api/sync`, { user: 'ann', cursor: 0, docs: [doc('leak', 1)] }, c)).status).toBe(409); });
});
describe('edges', () => {
  it('will not read a large body before anybody signs in', async () => { expect((await post(`${base}/api/login`, { name: 'x'.repeat(9000), pass: 'y' })).status).toBe(413); });
  it('refuses cross-site posts and non-JSON posts', async () => { expect((await post(`${base}/api/login`, { name: 'bob', pass: 'password1' }, '', { origin: 'https://evil.example' })).status).toBe(403); expect((await fetch(`${base}/api/login`, { method: 'POST', body: 'a=b' })).status).toBe(415); });
  it('serves the app with a content policy and never leaves its folder', async () => {
    const r = await fetch(`${base}/`); expect(await r.text()).toContain('hi'); expect(r.headers.get('content-security-policy')).toContain("default-src 'self'");
    for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt', '/assets/../../secret.txt', '/%00']) { const status = await new Promise((ok) => { const u = new URL(base); request({ host: u.hostname, port: u.port, path }, (res) => { res.resume(); ok(res.statusCode); }).end(); }); expect(status, path).not.toBe(200); }
  });
  it('will not fetch private addresses', async () => {
    for (const ip of ['127.0.0.1', '10.1.1.1', '169.254.169.254', '192.168.0.1', '172.20.0.1', '100.100.1.1', '0.0.0.0', '::1', '::', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::']) expect(isPublic(ip), ip).toBe(false); for (const ip of ['8.8.8.8', '2606:4700::1111']) expect(isPublic(ip)).toBe(true);
    const c = jar(await post(`${base}/api/login`, { name: 'bob', pass: 'password1' })); for (const url of ['http://127.0.0.1/x.ics', 'http://localhost/x', 'http://[::1]/', 'http://2130706433/', 'file:///etc/passwd', 'https://a:b@example.com/', 'http://example.com:22/', 'nonsense']) expect((await post(`${base}/api/feed`, { url }, c)).status, url).toBe(400);
    expect((await post(`${base}/api/feed`, { url: 'https://example.com' })).status).toBe(401);
  });
});

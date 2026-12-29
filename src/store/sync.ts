import { create } from 'zustand';
import { MAKER } from '@/brand';
import { COLS, LOCAL_ONLY, type Base, type Col, type Settings } from './schema';
import { flush, halt, onLocalChange, receive, useStore, wipe } from './store';

interface Sync { /** null = still finding out, false = plain static hosting with no accounts */ server: boolean | null; signup: 'open' | 'code' | 'closed'; user: string | null; state: 'idle' | 'busy' | 'offline' | 'signedout' | 'error'; error?: string; last?: number; /** true when this planner belongs to one person and opens only with the password */ locked: boolean; /** what is missing when a new copy is not set up yet */ problem?: 'database' | 'password'; host?: 'vercel' | 'render' | 'own'; /** showing the password page */ gate: boolean; /** the first answer from the server is in, or there is none to wait for */ booted: boolean }

// ---- what this browser remembers. Always read fresh from storage, because other tabs share it. ----
const KEY = 'saal-sync'; const DIRTY = 'saal-dirty:';
/** user = whose data is on this device. epoch changes whenever that answer changes, so late replies and stale tabs can tell. */
interface Memo { user: string | null; cursor: number; epoch: string; /** the server has a password */ locked?: boolean; /** signed out here, so ask again even without a connection */ out?: boolean }
const memo = (): Memo => { try { return { user: null, cursor: 0, epoch: '', ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { user: null, cursor: 0, epoch: '' }; } };
const save = (m: Partial<Memo>) => localStorage.setItem(KEY, JSON.stringify({ ...memo(), ...m }));
const shut = (m: Memo) => !!m.locked && (!m.user || !!m.out);
export const useSync = create<Sync>(() => ({ server: null, signup: 'closed', user: null, state: 'idle', locked: !!memo().locked, gate: shut(memo()), booted: false }));
/** The epoch this tab belongs to. If storage holds another one, this tab is out of date and must not send or save. */
let mine = memo().epoch; const stale = () => memo().epoch !== mine;
const changeOwner = (m: Partial<Memo>) => { mine = Math.random().toString(36).slice(2); save({ ...m, epoch: mine }); };
/** One storage key per unsent record, holding the time of its change, so two tabs can never erase each other's marks. */
const mark = (c: Col, d: Base) => localStorage.setItem(`${DIRTY}${c}/${d.id}`, String(d.u));
const unmark = (k: string, sentAt: number) => { const at = localStorage.getItem(DIRTY + k); if (at !== null && Number(at) <= sentAt) localStorage.removeItem(DIRTY + k); };
const unsent = () => Object.keys(localStorage).filter((k) => k.startsWith(DIRTY)).map((k) => k.slice(DIRTY.length));
const forget = () => { for (const k of unsent()) localStorage.removeItem(DIRTY + k); };
const split = (k: string): [Col, string] => { const i = k.indexOf('/'); return [k.slice(0, i) as Col, k.slice(i + 1)]; };
/** Changes that have not reached the server yet. */
export const pending = () => (memo().user ? unsent().length : 0);
/** Whose planner is on this device, even when signed out. */
export const localOwner = () => memo().user;

export class ApiError extends Error { constructor(message: string, readonly status: number) { super(message); } }
async function api<T>(path: string, body?: unknown): Promise<T> {
  let r: Response; try { r = await fetch(`api/${path}`, body === undefined ? { cache: 'no-store', signal: AbortSignal.timeout(12_000) } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new ApiError('No connection to the server right now.', 0); }
  const j = (await r.json().catch(() => null)) as (T & { error?: string }) | null; if (!r.ok || !j) throw new ApiError(j?.error ?? 'The server did not answer properly.', r.status); return j;
}

// Cycle settings stay on the device along with the cycle log.
const outgoing = (c: Col, d: Base): Base => { if (c !== 'settings') return d; const { cycle: _, ...rest } = d as Settings; return rest; };
const incoming = (c: Col, d: Base, force?: boolean) => { if (!COLS.includes(c) || LOCAL_ONLY.has(c)) return; const here = useStore.getState().data.settings.me; receive(c, c === 'settings' ? ({ ...d, cycle: here?.cycle } as Settings) : d, force); };

interface Reply { cursor: number; more: boolean; docs: { c: Col; d: Base }[]; fix: { c: Col; d: Base }[]; bad: string[] }
class Stale extends Error {}
const bytes = new TextEncoder();
/** One round trip. Throws Stale if the owner changed while the request was in the air, and then nothing is applied. */
async function trip(send: boolean, force?: Set<Col>): Promise<{ more: boolean; bad: number }> {
  if (stale()) throw new Stale(); const { user, cursor } = memo(); const epoch = mine; const moved = () => stale() || mine !== epoch; const data = useStore.getState().data; const docs: { c: Col; d: Base }[] = []; const sent: [string, number][] = []; let size = 0;
  if (send) for (const k of unsent()) {
    const [c, id] = split(k); const d = data[c]?.[id] as Base | undefined; const at = Number(localStorage.getItem(DIRTY + k));
    if (!d && at < Date.now() - 600_000) unmark(k, at);
    if (!d || d.u < at) continue; // another tab changed it and the news has not arrived here yet
    const out = outgoing(c, d); size += bytes.encode(JSON.stringify(out)).length + 40; if ((size > 3_500_000 && docs.length) || docs.length >= 1000) break; docs.push({ c, d: out }); sent.push([k, d.u]);
  }
  const r = await api<Reply>('sync', { user, cursor, docs }); if (moved()) throw new Stale();
  for (const { c, d } of r.docs) incoming(c, d, force?.has(c));
  const now = useStore.getState().data; const sentAt = new Map(sent);
  for (const { c, d } of r.fix) { const here = now[c]?.[d.id] as Base | undefined; if (!here || here.u <= (sentAt.get(`${c}/${d.id}`) ?? 0)) incoming(c, d, true); }
  if (!(await flush())) throw new Error('This browser is out of space, so syncing has paused.');
  if (moved()) throw new Stale();
  for (const [k, u] of sent) unmark(k, u); save({ cursor: r.cursor }); // only once everything is safely on disk
  return { more: r.more || (send && docs.length > 0 && unsent().some((k) => !sentAt.has(k))), bad: r.bad.length };
}
let timer: ReturnType<typeof setTimeout> | undefined; let running: Promise<void> | null = null; let again = false;
const soon = (ms = 1500) => { clearTimeout(timer); timer = setTimeout(() => void syncNow(), ms); };
const oneTab = <T,>(fn: () => Promise<T>): Promise<T> => (navigator.locks ? (navigator.locks.request('saal-sync', fn) as Promise<T>) : fn());
export function syncNow(): Promise<void> {
  if (!memo().user || !useSync.getState().user) return Promise.resolve(); if (running) { again = true; return running; }
  useSync.setState({ state: 'busy', error: undefined });
  running = oneTab(async () => { let bad = 0; for (let i = 0; i < 200; i++) { const r = await trip(true); bad += r.bad; if (!r.more) break; } return bad; })
    .then((bad) => useSync.setState(bad ? { state: 'error', error: `${bad} ${bad === 1 ? 'record is' : 'records are'} too large to sync and will stay on this device only.` } : { state: 'idle', last: Date.now() }))
    .catch((e: unknown) => { if (e instanceof Stale) return; const s = e instanceof ApiError ? e.status : -1; if (s === 401 || s === 409) { const { locked } = useSync.getState(); if (locked) save({ out: true }); useSync.setState({ state: 'signedout', user: null, gate: locked }); } else useSync.setState({ state: s === 0 ? 'offline' : 'error', error: (e as Error).message }); })
    .finally(() => { running = null; if (again) { again = false; soon(50); } });
  return running;
}
function markAll() { const data = useStore.getState().data; for (const c of COLS) if (!LOCAL_ONLY.has(c)) for (const d of Object.values(data[c]) as Base[]) if (d.u > 1) mark(c, d); }

/**
 * merge = keep what is on this device and combine it with the account; replace = throw this device's copy away.
 * If the device holds somebody else's planner, `clearOwner` must be true: two people's planners are never mixed.
 */
async function enter(path: 'login' | 'signup', name: string, pass: string, mode: 'merge' | 'replace', clearOwner: boolean, code?: string) {
  const owner = memo().user; const other = owner !== null && (path === 'signup' || owner.toLowerCase() !== name.toLowerCase());
  if (other && !clearOwner) throw new ApiError(`This device holds ${owner}’s planner. Tick the box to clear it first.`, 0);
  const { user } = await api<{ user: string }>(path, { name, pass, code });
  if (other) mode = 'replace';
  // Clear first and only then change whose planner this is: if clearing fails, nobody's records end up under another name.
  if (mode === 'replace') { changeOwner({}); await wipe(); forget(); } changeOwner({ cursor: 0, user, out: false });
  useSync.setState({ user, state: 'busy' });
  if (mode === 'merge' && owner === null) {
    // Take the account's own look and calendars first, so a brand new device never overwrites them with its defaults.
    try { for (let i = 0; i < 200; i++) if (!(await trip(false, new Set<Col>(['settings', 'cats']))).more) break; } catch (e) { changeOwner({ user: null }); useSync.setState({ user: null, state: 'idle' }); throw e; }
    markAll();
  }
  await syncNow(); void checkUpdate();
}
export const login = (name: string, pass: string, mode: 'merge' | 'replace' = 'merge', clearOwner = false) => enter('login', name, pass, mode, clearOwner);
export const signup = (name: string, pass: string, code?: string, clearOwner = false) => enter('signup', name, pass, 'merge', clearOwner, code);
export async function logout(clear: boolean) {
  if (clear) { await syncNow(); if (pending()) throw new ApiError('Some changes have not reached the server yet, so nothing was cleared. Try again when you are online.', 0); }
  await api('logout', {}); const { locked } = useSync.getState(); if (locked) save({ out: true }); useSync.setState({ user: null, state: 'idle', gate: locked });
  if (clear) { changeOwner({ user: null, cursor: 0 }); forget(); await wipe(); }
}
export const changePassword = (old: string, pass: string) => api('password', { old, pass });
export async function deleteAccount(pass: string) { await api('delete-account', { pass }); changeOwner({ user: null, cursor: 0 }); forget(); useSync.setState({ user: null, state: 'idle', gate: useSync.getState().locked }); }
/** The password page: opens the planner only once the account's copy is here, so nothing half-loaded is shown. */
export async function unlock(pass: string) { await login('owner', pass); useSync.setState({ gate: false }); }
/** Empties this device. A signed-in device then fetches the account's copy again from the start. */
export async function eraseDevice() { changeOwner({ cursor: 0 }); forget(); await wipe(); }
/** Fetches a subscribed calendar through the server, because browsers cannot read other sites directly. */
export async function fetchFeed(url: string): Promise<string> { if (!useSync.getState().user) throw new ApiError('Calendar subscriptions need the self-hosted server and a signed-in account. You can still import an .ics file.', 0); return (await api<{ text: string }>('feed', { url })).text; }

// ---- new versions ----
export interface Update { version: string; latest: string | null; at: number | null; newer: boolean; host: 'vercel' | 'render' | 'own'; repo: string | null; /** true when one press installs it */ press?: boolean }
/** going: being built and put online. slow: it should have arrived by now. */
interface Updating { info: Update | null; step: 'idle' | 'going' | 'done' | 'slow'; error?: string }
export const useUpdate = create<Updating>(() => ({ info: null, step: 'idle' }));
/** True for the maker's own planner on Vercel, connected to the public project itself: every change goes online without anybody pressing anything. */
export const updatesItself = (i: Pick<Update, 'host' | 'repo'>) => i.host === 'vercel' && !!i.repo && `https://github.com/${i.repo}`.toLowerCase() === MAKER.code.toLowerCase();
/** The server looks at GitHub a few times a day at most and remembers the answer; `now` makes it look again. */
export async function checkUpdate(now = false): Promise<Update | null> { try { const info = await api<Update>(now ? 'update?now=1' : 'update'); useUpdate.setState({ info }); return info; } catch (e) { if (now) throw e; return null; } }

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Installs the newest version and waits until it is the one answering. The planner stays usable all the while. */
export async function installUpdate(every = 8000) {
  if (useUpdate.getState().step === 'going') return; useUpdate.setState({ step: 'going', error: undefined });
  try { await api('update', {}); } catch (e) { return useUpdate.setState({ step: 'idle', error: (e as Error).message }); }
  for (const end = Date.now() + 10 * 60_000; Date.now() < end; ) { await pause(every); const i = await checkUpdate(); if (i && !i.newer) return useUpdate.setState({ step: 'done' }); }
  useUpdate.setState({ step: 'slow' });
}
/** Saves the key that installs updates, or forgets it. It is stored on the planner's own server and never sent back. */
export async function setUpdater(key: string) { await api('updater', { key }); await checkUpdate(); }
/** Opens the new version. The old one is kept for offline use, so it is swapped first. */
export async function openNew() {
  try { await flush(); const w = navigator.serviceWorker; const reg = await w?.getRegistration(); if (reg) { const swapped = new Promise((r) => w.addEventListener('controllerchange', r, { once: true })); await Promise.race([reg.update().then(() => (reg.installing || reg.waiting ? swapped : undefined)), pause(8000)]); } } catch { /* a plain reload still works */ }
  location.reload();
}

export async function startSync() {
  onLocalChange((c, d) => { if (LOCAL_ONLY.has(c) || stale() || !memo().user) return; mark(c, d); soon(); });
  // Another tab signed in, signed out or erased things: this one is out of date, so start again.
  window.addEventListener('storage', (e) => { if (e.key === KEY && stale()) { halt(); location.reload(); } });
  try { const i = await api<{ saal: number; signup: Sync['signup']; user: string | null; locked?: boolean; problem?: Sync['problem']; host?: Sync['host'] }>('info'); if (i.saal !== 1) throw new Error(); const u = memo().user; const ours = !!i.user && i.user === u; const locked = !!i.locked; save({ locked }); useSync.setState({ server: true, signup: i.signup, user: ours ? i.user : null, state: u && !ours ? 'signedout' : 'idle', locked, problem: i.problem, host: i.host, gate: locked && !ours }); }
  catch (e) { const m = memo(); const down = (m.user || m.locked) && e instanceof ApiError; const gate = shut(m); useSync.setState({ server: !!down, user: down && !gate ? m.user : null, state: down ? 'offline' : 'idle', locked: !!m.locked, gate }); }
  if (!useSync.getState().server) return useSync.setState({ booted: true }); await syncNow(); useSync.setState({ booted: true }); void checkUpdate();
  window.addEventListener('online', () => soon(100)); let looked = Date.now(); document.addEventListener('visibilitychange', () => { if (document.hidden) return; soon(100); if (Date.now() - looked > 3_600_000) { looked = Date.now(); void checkUpdate(); } }); // Look for news every minute while somebody is here. A page left open and untouched stops asking, so a free database can sleep.
  let touched = Date.now(); const here = () => { const idle = Date.now() - touched > 180_000; touched = Date.now(); if (idle) soon(50); };
  for (const e of ['pointerdown', 'keydown', 'pointermove'] as const) window.addEventListener(e, here, { passive: true });
  setInterval(() => { if (!document.hidden && Date.now() - touched < 180_000) soon(0); }, 60_000);
}

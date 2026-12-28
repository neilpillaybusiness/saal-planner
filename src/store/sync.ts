import { create } from 'zustand';
import { COLS, LOCAL_ONLY, type Base, type Col, type Settings } from './schema';
import { flush, halt, onLocalChange, receive, useStore, wipe } from './store';

interface Sync { /** null = still finding out, false = plain static hosting with no accounts */ server: boolean | null; signup: 'open' | 'code' | 'closed'; user: string | null; state: 'idle' | 'busy' | 'offline' | 'signedout' | 'error'; error?: string; last?: number }
export const useSync = create<Sync>(() => ({ server: null, signup: 'closed', user: null, state: 'idle' }));

// ---- what this browser remembers. Always read fresh from storage, because other tabs share it. ----
const KEY = 'saal-sync'; const DIRTY = 'saal-dirty:';
/** user = whose data is on this device. epoch changes whenever that answer changes, so late replies and stale tabs can tell. */
interface Memo { user: string | null; cursor: number; epoch: string }
const memo = (): Memo => { try { return { user: null, cursor: 0, epoch: '', ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { user: null, cursor: 0, epoch: '' }; } };
const save = (m: Partial<Memo>) => localStorage.setItem(KEY, JSON.stringify({ ...memo(), ...m }));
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
  let r: Response; try { r = await fetch(`api/${path}`, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); } catch { throw new ApiError('No connection to the server right now.', 0); }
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
    const out = outgoing(c, d); size += bytes.encode(JSON.stringify(out)).length + 40; if ((size > 5_000_000 && docs.length) || docs.length >= 1000) break; docs.push({ c, d: out }); sent.push([k, d.u]);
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
    .catch((e: unknown) => { if (e instanceof Stale) return; const s = e instanceof ApiError ? e.status : -1; if (s === 401 || s === 409) useSync.setState({ state: 'signedout', user: null }); else useSync.setState({ state: s === 0 ? 'offline' : 'error', error: (e as Error).message }); })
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
  if (mode === 'replace') { changeOwner({}); await wipe(); forget(); } changeOwner({ cursor: 0, user });
  useSync.setState({ user, state: 'busy' });
  if (mode === 'merge' && owner === null) {
    // Take the account's own look and calendars first, so a brand new device never overwrites them with its defaults.
    try { for (let i = 0; i < 200; i++) if (!(await trip(false, new Set<Col>(['settings', 'cats']))).more) break; } catch (e) { changeOwner({ user: null }); useSync.setState({ user: null, state: 'idle' }); throw e; }
    markAll();
  }
  await syncNow();
}
export const login = (name: string, pass: string, mode: 'merge' | 'replace' = 'merge', clearOwner = false) => enter('login', name, pass, mode, clearOwner);
export const signup = (name: string, pass: string, code?: string, clearOwner = false) => enter('signup', name, pass, 'merge', clearOwner, code);
export async function logout(clear: boolean) {
  if (clear) { await syncNow(); if (pending()) throw new ApiError('Some changes have not reached the server yet, so nothing was cleared. Try again when you are online.', 0); }
  await api('logout', {}); useSync.setState({ user: null, state: 'idle' });
  if (clear) { changeOwner({ user: null, cursor: 0 }); forget(); await wipe(); }
}
export const changePassword = (old: string, pass: string) => api('password', { old, pass });
export async function deleteAccount(pass: string) { await api('delete-account', { pass }); changeOwner({ user: null, cursor: 0 }); forget(); useSync.setState({ user: null, state: 'idle' }); }
/** Empties this device. A signed-in device then fetches the account's copy again from the start. */
export async function eraseDevice() { changeOwner({ cursor: 0 }); forget(); await wipe(); }
/** Fetches a subscribed calendar through the server, because browsers cannot read other sites directly. */
export async function fetchFeed(url: string): Promise<string> { if (!useSync.getState().user) throw new ApiError('Calendar subscriptions need the self-hosted server and a signed-in account. You can still import an .ics file.', 0); return (await api<{ text: string }>('feed', { url })).text; }

export async function startSync() {
  onLocalChange((c, d) => { if (LOCAL_ONLY.has(c) || stale() || !memo().user) return; mark(c, d); soon(); });
  // Another tab signed in, signed out or erased things: this one is out of date, so start again.
  window.addEventListener('storage', (e) => { if (e.key === KEY && stale()) { halt(); location.reload(); } });
  try { const i = await api<{ saal: number; signup: Sync['signup']; user: string | null }>('info'); if (i.saal !== 1) throw new Error(); const u = memo().user; const ours = !!i.user && i.user === u; useSync.setState({ server: true, signup: i.signup, user: ours ? i.user : null, state: u && !ours ? 'signedout' : 'idle' }); }
  catch (e) { const down = memo().user && e instanceof ApiError; useSync.setState({ server: !!down, user: down ? memo().user : null, state: down ? 'offline' : 'idle' }); }
  if (!useSync.getState().server) return; await syncNow();
  window.addEventListener('online', () => soon(100)); document.addEventListener('visibilitychange', () => { if (!document.hidden) soon(100); }); setInterval(() => { if (!document.hidden) soon(0); }, 60_000);
}

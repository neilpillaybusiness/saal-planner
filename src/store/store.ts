import { forgetAi } from '@/ai/config';
import { useMemo } from 'react';
import { create } from 'zustand';
import { YEAR } from '@/brand';
import { clampDay, inYear, phase, today, type ISO } from '@/lib/date';
import { setFor } from '@/data/holidays';
import * as idb from './idb';
import { COLS, type Base, type Col, type Cols, type Log, type LogKind, type LogKinds, type Settings } from './schema';

type Data = { [K in Col]: Record<string, Cols[K]> };
interface Toast { id: number; text: string; undo?: () => void }
interface State { ready: boolean; broken?: string; data: Data; toast: Toast | null }

const empty = () => Object.fromEntries(COLS.map((c) => [c, {}])) as unknown as Data;
export const useStore = create<State>(() => ({ ready: false, data: empty(), toast: null }));

export const uid = () => crypto.randomUUID?.().slice(0, 13).replace('-', '') ?? Math.random().toString(36).slice(2, 14);

// ---- writing -------------------------------------------------------------
let queue = new Map<string, unknown>();
let timer: ReturnType<typeof setTimeout> | undefined;
let recording: Map<string, { col: Col; id: string; before: Base | undefined }> | null = null;
const listeners = new Set<(col: Col, doc: Base) => void>();
/** The sync client listens here for local changes. */
export const onLocalChange = (fn: (col: Col, doc: Base) => void) => { listeners.add(fn); return () => void listeners.delete(fn); };
const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('saal');

let writing: Promise<boolean> = Promise.resolve(true);
/** Saves everything waiting, one batch at a time. Resolves to false if the browser refused, and keeps those rows for the next try. */
function flush(): Promise<boolean> {
  clearTimeout(timer); timer = undefined;
  return (writing = writing.then(async () => {
    const rows = [...queue]; queue = new Map(); if (!rows.length) return true;
    try { await idb.saveMany(rows); channel?.postMessage(rows); return true; }
    catch (e) { for (const [k, v] of rows) if (!queue.has(k)) queue.set(k, v); console.error('Could not save', e); say('Your browser refused to save that. Check free space, or download a backup from settings.'); return false; }
  }));
}
/** Always later than the record's last change, so an edit wins even on a device whose clock runs slow. */
const stamp = (col: Col, id: string) => Math.max(Date.now(), ((useStore.getState().data[col][id] as Base | undefined)?.u ?? 0) + 1);
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) void flush(); });

let halted = false;
/** Stops this tab from saving anything more, just before it reloads because another tab changed whose planner this is. */
export const halt = () => { halted = true; queue.clear(); clearTimeout(timer); };
function write(col: Col, doc: Base, local = true) {
  if (halted) return;
  const s = useStore.getState(); const before = s.data[col][doc.id] as Base | undefined;
  if (recording) { const k = `${col}/${doc.id}`; if (!recording.has(k)) recording.set(k, { col, id: doc.id, before }); }
  useStore.setState({ data: { ...s.data, [col]: { ...s.data[col], [doc.id]: doc } } as Data });
  queue.set(`${col}/${doc.id}`, doc); timer ??= setTimeout(() => void flush(), 250);
  if (local) listeners.forEach((l) => l(col, doc));
}

/** Dates a person sets. Whatever a screen hands over, these stay inside the planner's year. Repeating events may have begun earlier. */
const DATED: Partial<Record<Col, string[]>> = { events: ['date', 'endDate'], tasks: ['date'], goals: ['due'], pots: ['due'], content: ['date'], deals: ['nextDate'], tx: ['date'], meals: ['date'], workouts: ['date'] };
function inside<T extends object>(col: Col, doc: T): T {
  const keys = DATED[col]; if (!keys || (col === 'events' && (doc as { repeat?: unknown }).repeat)) return doc;
  const d = doc as Record<string, unknown>; const bad = keys.filter((k) => typeof d[k] === 'string' && d[k] !== '' && !inYear(d[k] as string)); return bad.length ? { ...doc, ...Object.fromEntries(bad.map((k) => [k, clampDay(d[k] as string)])) } : doc;
}
type New<K extends Col> = Omit<Cols[K], 'id' | 'u'> & { id?: string };
/** Things that record a day. Before 1 January there is no day to record, so these wait. Weight is allowed: setup asks for it. */
const RECORDS = new Set<Col>(['checks', 'meals', 'workouts', 'tx']); let refused = false;
const tooEarly = (col: Col, kind?: string) => { if (phase() !== 'before' || !(RECORDS.has(col) || (col === 'logs' && kind !== 'weight'))) return false; refused = true; if (!recording) say(`Logging opens on 1 January ${YEAR}.`); return true; };
/** Create or replace a record. Returns its id. */
export function put<K extends Col>(col: K, doc: New<K>): string {
  const id = doc.id ?? uid(); if (tooEarly(col, (doc as { kind?: string }).kind)) return id; write(col, { ...inside(col, doc), id, u: stamp(col, id) } as unknown as Base); return id;
}
export function patch<K extends Col>(col: K, id: string, p: Partial<Cols[K]>) {
  const cur = useStore.getState().data[col][id]; if (cur) write(col, { ...inside(col, { ...cur, ...p }), id, u: stamp(col, id) } as unknown as Base);
}
export function del(col: Col, id: string) {
  const cur = useStore.getState().data[col][id]; if (cur) write(col, { ...(cur as Base), u: stamp(col, id), del: 1 });
}
/** Apply a record that came from the server or a backup. Newest change wins, unless `force` says the other side has the final word. */
export function receive(col: Col, doc: Base, force = false) {
  const cur = useStore.getState().data[col]?.[doc.id] as Base | undefined;
  if (!cur || cur.u < doc.u || force) write(col, doc, false);
}

/** Run several writes as one action, then show "text — Undo". Use for anything destructive or bulk. */
export function act(text: string, fn: () => void) {
  if (recording) { fn(); return; }
  recording = new Map(); refused = false;
  let log: typeof recording;
  try { fn(); } finally { log = recording; recording = null; }
  if (refused && !log!.size) return say(`Logging opens on 1 January ${YEAR}.`);
  const after = new Map([...log!].map(([k, { col, id }]) => [k, (useStore.getState().data[col][id] as Base | undefined)?.u]));
  // Anything changed again since, here or on another device, is left alone.
  say(text, () => { for (const [k, { col, id, before }] of log!) if ((useStore.getState().data[col][id] as Base | undefined)?.u !== after.get(k)) continue; else before ? write(col, { ...before, u: stamp(col, id) }) : del(col, id); });
}
let tid = 0; let tt: ReturnType<typeof setTimeout>;
export function say(text: string, undo?: () => void) {
  clearTimeout(tt); useStore.setState({ toast: { id: ++tid, text, undo } });
  tt = setTimeout(() => useStore.setState({ toast: null }), undo ? 7000 : 4000);
}
export const hush = () => useStore.setState({ toast: null });

// ---- reading -------------------------------------------------------------
export const alive = <T extends Base>(r: Record<string, T>): T[] => Object.values(r).filter((d) => !d.del);
/** All live records of a collection, unsorted. Re-renders only when that collection changes. */
export function useAll<K extends Col>(col: K): Cols[K][] {
  const r = useStore((s) => s.data[col]) as Record<string, Cols[K]>;
  return useMemo(() => alive(r), [r]);
}
export function useOne<K extends Col>(col: K, id: string | undefined): Cols[K] | undefined {
  const d = useStore((s) => (id ? s.data[col][id] : undefined)) as Cols[K] | undefined; return d?.del ? undefined : d;
}
export const getAll = <K extends Col>(col: K): Cols[K][] => alive(useStore.getState().data[col] as Record<string, Cols[K]>);
export const getOne = <K extends Col>(col: K, id: string): Cols[K] | undefined => { const d = useStore.getState().data[col][id] as Cols[K] | undefined; return d?.del ? undefined : d; };

// ---- day logs ------------------------------------------------------------
export const useLog = <K extends LogKind>(date: ISO, kind: K): LogKinds[K] | undefined => (useOne('logs', `${date}:${kind}`) as Log<K> | undefined)?.v;
export const getLog = <K extends LogKind>(date: ISO, kind: K): LogKinds[K] | undefined => (getOne('logs', `${date}:${kind}`) as Log<K> | undefined)?.v;
/** Merge into a day log. Pass null to clear it. */
export function setLog<K extends LogKind>(date: ISO, kind: K, v: Partial<LogKinds[K]> | null) {
  const id = `${date}:${kind}`; if (v === null) return del('logs', id);
  put('logs', { id, date, kind, v: { ...(getLog(date, kind) ?? {}), ...v } } as unknown as New<'logs'>);
}
/** date → value for one kind. */
export function useLogs<K extends LogKind>(kind: K): Map<ISO, LogKinds[K]> {
  const all = useAll('logs');
  return useMemo(() => new Map(all.filter((l) => l.kind === kind).map((l) => [l.date, l.v as LogKinds[K]])), [all, kind]);
}

// ---- settings ------------------------------------------------------------
const locale = typeof navigator === 'undefined' ? 'en-IN' : navigator.language;
const guessCurrency = () => {
  const region = locale.split('-')[1]; const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (region === 'IN' || tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta') return 'INR';
  return ({ US: 'USD', GB: 'GBP', AE: 'AED', AU: 'AUD', CA: 'CAD', SG: 'SGD', JP: 'JPY' } as Record<string, string>)[region] ?? (tz.startsWith('Europe/') ? 'EUR' : 'USD');
};
export const TODAY_BLOCKS = ['plan', 'tasks', 'habits', 'water', 'sleep', 'mood', 'food', 'move', 'read', 'sit', 'money', 'cycle', 'notes', 'ahead'] as const;
export const defaultSettings = (): Settings => ({
  id: 'me', u: 0, name: '', started: today(), look: 3, theme: 'ember', mode: 'dark', fontHead: 'shoulders', fontBody: 'schibsted', scale: 1, corners: 'round', density: 'roomy',
  weekStart: 1, h24: false, units: 'metric', currency: guessCurrency(), motion: 'full', off: [], today: [...TODAY_BLOCKS], holidays: setFor(guessCurrency()),
  targets: { water: 2000, sleep: 8, steps: 8000, workouts: 3, read: 20, sit: 10 },
});
const base = defaultSettings();
export const useSettings = (): Settings => { const s = useStore((st) => st.data.settings.me); return useMemo(() => (s ? { ...base, ...s, targets: { ...base.targets, ...s.targets } } : base), [s]); };
export const getSettings = (): Settings => { const s = useStore.getState().data.settings.me; return s ? { ...base, ...s, targets: { ...base.targets, ...s.targets } } : base; };
export const setSettings = (p: Partial<Settings>) => void put('settings', { ...getSettings(), ...p, id: 'me' });
export const setTargets = (p: Partial<Settings['targets']>) => setSettings({ targets: { ...getSettings().targets, ...p } });

// ---- start, backup -------------------------------------------------------
export const DEFAULT_CATS: { id: string; name: string; slot: Cols['cats']['slot'] }[] = [
  { id: 'work', name: 'Work', slot: 4 }, { id: 'family', name: 'Family', slot: 2 }, { id: 'health', name: 'Health', slot: 3 }, { id: 'friends', name: 'Friends', slot: 7 }, { id: 'me', name: 'Just me', slot: 1 },
];
export async function start() {
  const data = empty();
  try {
    for (const [k, v] of await idb.loadAll()) { const i = k.indexOf('/'); const c = k.slice(0, i) as Col; if (data[c]) (data[c] as Record<string, unknown>)[k.slice(i + 1)] = v; }
    void navigator.storage?.persist?.();
  } catch (e) { console.error(e); useStore.setState({ broken: 'This browser is blocking storage, so nothing you type will be kept. Private windows often do this.' }); }
  useStore.setState({ data, ready: true });
  // Settings saved with the first design: move them to the current look and offer the new setup. Everything they wrote stays.
  const old = data.settings.me; if (old && old.look !== 3) { const { theme, mode, fontHead, fontBody, corners } = defaultSettings(); const first = !old.look; put('settings', { ...old, look: 3, fontHead, fontBody, ...(first ? { theme, mode, corners, custom: undefined, onboarded: undefined } : {}) }); }
  // u: 1 so that a synced copy always beats these defaults.
  if (!Object.keys(data.cats).length) DEFAULT_CATS.forEach((c, i) => write('cats', { ...c, order: i, u: 1 } as Base, false));
  if (channel) channel.onmessage = (e: MessageEvent<[string, Base][]>) => {
    const s = useStore.getState(); const next = { ...s.data } as Record<Col, Record<string, Base>>;
    for (const [k, v] of e.data) { const i = k.indexOf('/'); const c = k.slice(0, i) as Col; const cur = next[c]?.[v.id]; if (next[c] && (!cur || cur.u <= v.u)) next[c] = { ...next[c], [v.id]: v }; }
    useStore.setState({ data: next as unknown as Data });
  };
}
export const exportAll = () => JSON.stringify({ app: 'saal', v: 1, at: new Date().toISOString(), data: useStore.getState().data });
/** Merges a backup in. Newer records win, so importing twice is harmless. Returns how many records it read. */
export function importAll(text: string): number {
  let j: unknown; try { j = JSON.parse(text); } catch { throw new Error('That file is not a planner backup. It should end in .json.'); }
  const d = (j as { app?: string; data?: Record<string, Record<string, Base>> }); if (d?.app !== 'saal' || typeof d.data !== 'object') throw new Error('That JSON file did not come from this planner.');
  let n = 0;
  for (const c of COLS) for (const [id, doc] of Object.entries(d.data![c] ?? {})) if (doc && typeof doc === 'object' && doc.id === id && typeof doc.u === 'number') { receive(c, doc); listeners.forEach((l) => l(c, doc)); n++; }
  return n;
}
export async function wipe() { queue.clear(); clearTimeout(timer); timer = undefined; await writing; queue.clear(); await idb.clearAll(); useStore.setState({ data: empty() }); forgetAi(); await start(); }
export { flush };

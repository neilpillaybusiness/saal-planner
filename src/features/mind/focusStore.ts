import { create } from 'zustand';
import { toISO } from '@/lib/date';
import { say } from '@/store/store';
import { loadBell, ring } from './bell';
import { addFocus } from './data';
import { advance, type Focus } from './sit.logic';

const KEY = 'saal.focus';
function load(): Focus | null { try { const f = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Focus | null; return f && typeof f.startedAt === 'number' && f.work > 0 ? f : null; } catch { return null; } }

/** The running focus timer survives leaving the page and reloading. */
export const useFocus = create<{ focus: Focus | null }>(() => ({ focus: load() }));
let pending: ReturnType<typeof setTimeout> | undefined;

export function setFocus(focus: Focus | null) {
  useFocus.setState({ focus });
  try { if (focus) localStorage.setItem(KEY, JSON.stringify(focus)); else localStorage.removeItem(KEY); } catch { /* private window */ }
  schedule();
}
export function catchUp() {
  const before = useFocus.getState().focus; const next = advance(before, Date.now());
  if (next.focus === before || !before) return;
  setFocus(next.focus);
  if (next.done) { addFocus(toISO(new Date(next.done)), before.work); say(`Logged ${before.work} min of focus`); }
  const b = loadBell(); if (b.on) ring(b.vol);
}
function schedule() {
  clearTimeout(pending);
  const f = useFocus.getState().focus; if (!f || f.pausedAt) return;
  const end = f.startedAt + f.paused + (f.phase === 'work' ? f.work : f.rest) * 60_000;
  pending = setTimeout(catchUp, Math.max(250, end - Date.now()));
}
schedule();

import { add, diff, make, mon3, month, dom, year, type ISO } from '@/lib/date';
import type { Area, Goal, Step, Task } from '@/store/schema';

/** `since` is when the goal was started. It is not in the shared Goal type yet, so it is widened here. */
export type G = Goal & { since?: ISO };

export interface Progress { done: number; total: number; share: number; how: 'number' | 'steps' }
export function progress(g: Goal): Progress | null {
  const m = g.metric;
  if (m && m.to !== m.from) {
    const share = Math.min(1, Math.max(0, (m.now - m.from) / (m.to - m.from)));
    return { done: m.now, total: m.to, share, how: 'number' };
  }
  if (!g.steps.length) return null;
  const done = g.steps.filter((s) => s.done).length;
  return { done, total: g.steps.length, share: done / g.steps.length, how: 'steps' };
}

export interface Pace { text: string; how: string; state: 'done' | 'ahead' | 'on' | 'behind' | 'late' | 'waiting' }
const day = (d: ISO) => `${dom(d)} ${mon3(month(d))}`;
const weeks = (n: number) => `${n} ${n === 1 ? 'week' : 'weeks'}`;
const pct = (n: number) => `${Math.round(n * 100)}%`;

/** Share of the work done against share of the time gone, in weeks. */
export function pace(g: G, now: ISO): Pace | null {
  if (g.done) return { state: 'done', text: 'Done', how: '' };
  const end = g.due ?? make(g.year, 12, 31);
  const jan = make(g.year, 1, 1);
  const start = g.since && year(g.since) === g.year && g.since < end ? g.since : jan;
  const p = progress(g);
  if (now > end) return { state: 'late', text: `Due ${day(end)}. Move the date or close it`, how: p ? `${pct(p.share)} done when the date passed.` : '' };
  if (!p) return null;
  if (now < start) return { state: 'waiting', text: `Starts ${day(start)}`, how: '' };
  const total = Math.max(1, diff(end, start));
  const time = Math.min(1, diff(now, start) / total);
  const gap = Math.round(((p.share - time) * total) / 7);
  const what = p.how === 'steps' ? `${p.done} of ${p.total} steps` : `${g.metric!.now} of ${g.metric!.from} to ${g.metric!.to} ${g.metric!.unit}`;
  const how = `${what} (${pct(p.share)}) against ${pct(time)} of the time from ${day(start)} to ${day(end)} gone.`;
  if (Math.abs(gap) < 2) return { state: 'on', text: 'About on pace', how };
  return gap > 0 ? { state: 'ahead', text: `Ahead by about ${weeks(gap)}`, how } : { state: 'behind', text: `Behind by about ${weeks(-gap)}`, how };
}

export const nextStep = (g: Goal): Step | undefined => g.steps.find((s) => !s.done);
export const onList = (tasks: Task[], goalId: string, text: string) => tasks.some((t) => !t.done && t.goalId === goalId && t.title === text);

export function quarters(goals: Goal[], y: number): Goal[][] {
  const out: Goal[][] = [[], [], [], []];
  for (const g of [...goals].sort((a, b) => ((a.due ?? '9') < (b.due ?? '9') ? -1 : 1))) if (g.due && year(g.due) === y) out[Math.floor((month(g.due) - 1) / 3)].push(g);
  return out;
}

/** Lowest scoring area and the largest change since the previous reading. */
export function wheelNotes(now: Record<Area, number>, prev: Record<Area, number> | undefined, areas: Area[]) {
  const low = areas.reduce((a, b) => (now[b] < now[a] ? b : a));
  let change: { area: Area; by: number } | undefined;
  if (prev) for (const a of areas) { const by = now[a] - prev[a]; if (by && (!change || Math.abs(by) > Math.abs(change.by))) change = { area: a, by }; }
  return { low, change };
}

export const clampScore = (n: number) => Math.min(10, Math.max(1, Math.round(n)));
export const weekEnd = (start: ISO) => add(start, 6);

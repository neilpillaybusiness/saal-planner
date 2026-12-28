import { add, diff, dow, type ISO } from '@/lib/date';
import type { Check, Habit } from '@/store/schema';

export type State = Check['state'];
export type Checks = Map<string, State>;
export const key = (habitId: string, date: ISO) => `${habitId}:${date}`;
export const checkMap = (list: Check[]): Checks => new Map(list.map((c) => [key(c.habitId, c.date), c.state]));
export const counts = (s: State | undefined) => s === 'done' || s === 'tiny';
export const isWeekly = (h: Habit) => !h.days.length && !!h.per && h.per < 7;

/** Whether the habit can be expected on this day. Weekly-target habits can be done on any day. */
export const isDue = (h: Habit, date: ISO): boolean => date >= h.since && (!h.days.length || h.days.includes(dow(date)));

export interface Rate { done: number; due: number }
/** Done against expected over [from, to]. Skipped days are not expected. Weekly habits are counted in 7-day blocks ending at `to`. */
export function rate(h: Habit, checks: Checks, from: ISO, to: ISO): Rate {
  const start = from > h.since ? from : h.since;
  let done = 0; let due = 0;
  if (start > to) return { done, due };
  if (!isWeekly(h)) {
    for (let d = start; d <= to; d = add(d, 1)) {
      const s = checks.get(key(h.id, d));
      if (!isDue(h, d) || s === 'skip') continue;
      due++; if (counts(s)) done++;
    }
    return { done, due };
  }
  for (let end = to; end >= start; end = add(end, -7)) {
    let open = 0; let got = 0;
    for (let i = 0; i < 7; i++) {
      const d = add(end, -i); if (d < start) break;
      const s = checks.get(key(h.id, d));
      if (s !== 'skip') open++;
      if (counts(s)) got++;
    }
    const want = Math.min(open, Math.round((h.per! * open) / 7));
    due += want; done += Math.min(got, want);
  }
  return { done, due };
}

/** The last `n` due days up to today. Today only counts once it has a sticker. */
export function lastDue(h: Habit, checks: Checks, today: ISO, n = 28): Rate {
  if (isWeekly(h)) return rate(h, checks, add(today, -(n - 1)), today);
  let done = 0; let due = 0;
  for (let d = today; d >= h.since && due < n; d = add(d, -1)) {
    const s = checks.get(key(h.id, d));
    if (!isDue(h, d) || s === 'skip' || (d === today && !s)) continue;
    due++; if (counts(s)) done++;
  }
  return { done, due };
}

export interface Run { length: number; unit: 'day' | 'week'; end?: ISO }
/** The most recent unbroken run. Skipped and not-due days neither add to it nor break it. */
export function recentRun(h: Habit, checks: Checks, today: ISO): Run {
  let length = 0; let end: ISO | undefined;
  if (isWeekly(h)) {
    for (let e = today; e >= h.since; e = add(e, -7)) {
      let got = 0;
      for (let i = 0; i < 7; i++) if (counts(checks.get(key(h.id, add(e, -i))))) got++;
      if (got >= h.per!) { length++; end ??= e; } else if (length) break;
    }
    return { length, unit: 'week', end };
  }
  const floor = diff(today, h.since);
  for (let i = 0; i <= floor; i++) {
    const d = add(today, -i); const s = checks.get(key(h.id, d));
    if (s === 'skip') continue;
    if (counts(s)) { length++; end ??= d; }
    else if (isDue(h, d) && length) break;
  }
  return { length, unit: 'day', end };
}

export function weekCount(h: Habit, checks: Checks, date: ISO): number {
  let got = 0;
  for (let i = 0; i < 7; i++) if (counts(checks.get(key(h.id, add(date, -i))))) got++;
  return got;
}

export const sortHabits = (list: Habit[]) => [...list].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));

/** Where an arrow key lands on the board. Days after `now` hold nothing to focus, so it stops at the newest one. */
export function stepCell(at: [number, number], by: [number, number], rows: number, dates: ISO[], now: ISO): [number, number] {
  const past = dates.filter((d) => d <= now).length;
  return [Math.min(rows - 1, Math.max(0, at[0] + by[0])), Math.max(0, Math.min(past - 1, at[1] + by[1]))];
}

/** New order values after moving one item up or down. */
export function moved<T extends { id: string }>(list: T[], id: string, by: number): T[] {
  const i = list.findIndex((x) => x.id === id); const j = i + by;
  if (i < 0 || j < 0 || j >= list.length) return list;
  const out = [...list]; const [item] = out.splice(i, 1); out.splice(j, 0, item); return out;
}

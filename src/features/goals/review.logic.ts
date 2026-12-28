import { add, clampDay, diff, weekIn, type ISO } from '@/lib/date';
import { occurrences } from '@/lib/recur';
import type { Check, Event, Habit, Log, Task, Tx, Workout } from '@/store/schema';
import { checkMap, rate } from '../habits/habits.logic';

export interface WeekData { events: Event[]; tasks: Task[]; habits: Habit[]; checks: Check[]; logs: Log[]; workouts: Workout[]; tx: Tx[] }
export interface WeekStats {
  events: number; tasksDone: number; tasksOpen: Task[];
  habits: { done: number; due: number }; sleep?: { hours: number; nights: number };
  workouts: { n: number; mins: number }; spent?: number;
}

export const sleepHours = (bed: number, wake: number) => ((((wake - bed) % 1440) + 1440) % 1440) / 60;

/** The numbers for the seven days from `start`. `until` stops the count at today for an unfinished week. */
export function weekStats(d: WeekData, start: ISO, until: ISO): WeekStats {
  const end = add(start, 6); const upTo = until < end ? until : end;
  const inWeek = (x: ISO) => x >= start && x <= end;
  const checks = checkMap(d.checks);
  const habits = d.habits.filter((h) => !h.archived).reduce((sum, h) => { const r = rate(h, checks, start, upTo); return { done: sum.done + r.done, due: sum.due + r.due }; }, { done: 0, due: 0 });
  const nights = d.logs.filter((l) => l.kind === 'sleep' && inWeek(l.date)).map((l) => { const v = l.v as { bed: number; wake: number }; return sleepHours(v.bed, v.wake); });
  const moves = d.workouts.filter((w) => inWeek(w.date));
  const out = d.tx.filter((t) => t.dir === 'out' && inWeek(t.date));
  return {
    events: occurrences(d.events, start, end).length,
    tasksDone: d.tasks.filter((t) => t.done && t.date && inWeek(t.date)).length,
    tasksOpen: d.tasks.filter((t) => !t.done && t.date && inWeek(t.date)),
    habits,
    sleep: nights.length ? { hours: nights.reduce((a, b) => a + b, 0) / nights.length, nights: nights.length } : undefined,
    workouts: { n: moves.length, mins: moves.reduce((a, w) => a + w.mins, 0) },
    spent: out.length ? out.reduce((a, t) => a + t.amount, 0) : undefined,
  };
}

/** Near the end of a week you review that week; otherwise the one before. */
export function defaultWeek(thisStart: ISO, now: ISO): ISO {
  const before = add(thisStart, -7); return diff(now, thisStart) >= 5 || !weekIn(before).length ? thisStart : before;
}

/** Unfinished tasks go to the start of the next week, or today if that has already passed. */
export function moveDate(start: ISO, now: ISO): ISO {
  const next = add(start, 7);
  return clampDay(next > now ? next : now);
}

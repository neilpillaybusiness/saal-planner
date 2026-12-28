import { useMemo } from 'react';
import { add, dow, make, today, year, type ISO } from '@/lib/date';
import { habitDays } from '@/lib/habitdays';
import type { Settings } from '@/store/schema';
import { act, getAll, put, setTargets, useAll, useSettings } from '@/store/store';
import type { Add, Ctx } from './types';

const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
/** What the planner already knows, so nobody types it twice. */
export function useCtx(): Ctx {
  const settings = useSettings(); const logs = useAll('logs'); const workouts = useAll('workouts'); const tx = useAll('tx');
  return useMemo(() => {
    const from = add(today(), -30); const recent = logs.filter((l) => l.date >= from); const avg: Ctx['avg'] = {};
    const of = (k: string, f: (v: never) => number) => { const v = recent.filter((l) => l.kind === k).map((l) => f(l.v as never)); return v.length >= 5 ? mean(v) : undefined; };
    avg.sleep = of('sleep', (v: { bed: number; wake: number }) => ((v.wake - v.bed + 1440) % 1440) / 60); avg.water = of('water', (v: { ml: number }) => v.ml); avg.steps = of('steps', (v: { n: number }) => v.n);
    avg.weight = (logs.filter((l) => l.kind === 'weight').sort((a, b) => (a.date < b.date ? 1 : -1))[0]?.v as { kg: number } | undefined)?.kg;
    const w = workouts.filter((x) => x.date >= from); if (w.length >= 3) avg.workoutsPerWeek = Math.round((w.length / 30) * 70) / 10;
    const t = tx.filter((x) => x.date >= from); if (t.length >= 5) { avg.spendPerMonth = Math.round(t.filter((x) => x.dir === 'out').reduce((a, x) => a + x.amount, 0)); avg.incomePerMonth = Math.round(t.filter((x) => x.dir === 'in').reduce((a, x) => a + x.amount, 0)) || undefined; }
    avg.incomePerMonth ??= settings.income;
    return { settings, avg, year: year(today()) };
  }, [settings, logs, workouts, tx]);
}

export const describeAdd = (a: Add): string => ({
  target: () => `Target: ${(a as Extract<Add, { kind: 'target' }>).label}`, habit: () => 'Habit', event: () => 'Calendar', goal: () => 'Goal', task: () => 'To-do', budget: () => 'Budget', pot: () => 'Savings pot', content: () => 'Content idea',
}[a.kind])();

/** Puts the ticked parts of a plan into the planner as one undoable action. Same-named habits and goals are not added twice. */
export function applyPlan(name: string, adds: Add[], settings: Settings) {
  const T = today(); const Y = year(T); const slots = { body: 1, mind: 5, work: 4, money: 3, love: 7, family: 2, fun: 8, growth: 6 } as const; let k = Date.now(); let n = 0;
  const next = (days: number[]): ISO => { for (let i = 0; i < 7; i++) if (days.includes(dow(add(T, i)))) return add(T, i); return T; };
  act(`${name} is in your planner`, () => {
    const targets: Partial<Settings['targets']> = {};
    for (const a of adds) {
      n++; if (a.kind === 'target') targets[a.key] = a.value;
      else if (a.kind === 'habit') { if (!getAll('habits').some((h) => !h.archived && h.name.toLowerCase() === a.name.toLowerCase())) put('habits', { name: a.name, tiny: a.tiny, ...(a.days || a.per ? { days: a.days?.length === 7 ? [] : a.days ?? [], per: a.per } : habitDays(a.name)), area: a.area, slot: a.slot ?? slots[a.area], order: k++, since: T }); }
      else if (a.kind === 'event') { if (a.days.length) put('events', { title: a.title, date: next(a.days), start: a.start, end: Math.min(1439, a.start + a.mins), cat: a.cat, repeat: { freq: 'week', every: 1, days: a.days, ...(a.weeks ? { until: add(T, a.weeks * 7) } : {}) } }); }
      else if (a.kind === 'goal') { if (!getAll('goals').some((g) => !g.done && g.title.toLowerCase() === a.title.toLowerCase())) put('goals', { title: a.title, area: a.area, why: a.why, year: Y, due: make(T > make(Y, 10, 1) ? Y + 1 : Y, 12, 31), order: k++, steps: a.steps.map((text, i) => ({ id: `s${i}`, text })), ...(a.metric ? { metric: { ...a.metric, now: a.metric.from } } : {}) }); }
      else if (a.kind === 'task') put('tasks', { title: a.title, date: add(T, a.inDays), pri: a.pri ?? 2, order: k++ });
      else if (a.kind === 'budget') { const old = getAll('budgets').find((b) => b.cat === a.cat); put('budgets', { ...(old ? { id: old.id } : {}), cat: a.cat, limit: Math.round(a.limit) }); }
      else if (a.kind === 'pot') { if (!getAll('pots').some((p) => p.name.toLowerCase() === a.name.toLowerCase())) put('pots', { name: a.name, target: Math.round(a.target), saved: 0, slot: 3, ...(a.months ? { due: add(T, Math.round(a.months * 30.4)) } : {}) }); }
      else put('content', { title: a.title, channel: a.channel, stage: 'idea', goal: a.goal, ...(a.inDays !== undefined ? { date: add(T, a.inDays) } : {}) });
    }
    if (Object.keys(targets).length) setTargets(targets);
  });
  void settings; return n;
}

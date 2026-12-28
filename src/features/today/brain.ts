/**
 * The planner's scripts. No AI: each one is a short set of rules that can explain itself.
 * Everything here is a pure function so it can be tested and trusted.
 */
import { add, clock, diff, duration, inYear, type ISO } from '@/lib/date';
import type { Occ } from '@/lib/recur';
import type { Task } from '@/store/schema';

export interface Gap { from: number; to: number }
export const minsOf = (t: Task) => t.mins ?? (t.pri === 1 ? 45 : t.pri === 2 ? 30 : 20);

/** Free stretches of at least `least` minutes between fixed plans, keeping a breather around each. */
export function gaps(busy: Gap[], from: number, to: number, least = 15, breather = 10): Gap[] {
  const out: Gap[] = []; let at = from;
  for (const b of [...busy].sort((a, z) => a.from - z.from)) { const until = Math.min(b.from - breather, to); if (until - at >= least) out.push({ from: at, to: until }); at = Math.max(at, b.to + breather); }
  if (to - at >= least) out.push({ from: at, to }); return out;
}
export const busyOf = (occ: Occ[], tasks: Task[] = []): Gap[] => [
  ...occ.filter((o) => o.ev.start !== undefined).map((o) => ({ from: o.ev.start!, to: Math.max(o.ev.end ?? o.ev.start! + 60, o.ev.start! + 5) })),
  ...tasks.filter((t) => t.at !== undefined && !t.done).map((t) => ({ from: t.at!, to: t.at! + minsOf(t) })),
];

export interface Ranked { task: Task; score: number; why: string }
/** Order for a to-do list: must-dos, then what is overdue, then due today, then what moves a goal, then the quick ones. */
export function rank(tasks: Task[], day: ISO): Ranked[] {
  return tasks.map((task) => {
    const late = task.date ? diff(day, task.date) : 0; const parts: [number, string][] = [];
    if (task.pri === 1) parts.push([50, 'must do']); else if (task.pri === 2) parts.push([22, 'should do']);
    if (late > 0) parts.push([24 + Math.min(late, 14), late === 1 ? 'a day late' : `${late} days late`]); else if (task.date === day) parts.push([20, 'for today']);
    if (task.goalId) parts.push([14, 'moves a goal']);
    if (task.mins && task.mins <= 10) parts.push([10, `only ${task.mins} min`]);
    return { task, score: parts.reduce((a, [n]) => a + n, 0), why: parts.sort((a, b) => b[0] - a[0]).slice(0, 2).map(([, w]) => w).join(', ') || 'could do' };
  }).sort((a, b) => b.score - a.score || a.task.order - b.task.order);
}

export interface Placed { task: Task; at: number; mins: number; why: string }
export interface DayPlan { placed: Placed[]; left: { task: Task; why: string }[]; free: number; budget: number }
/**
 * Puts tasks into the free parts of the day.
 * Only fills 60% of free time (45% on a low-energy day), because the rest always goes somewhere.
 */
export function planDay({ tasks, occ, day, now, wake = 480, bed = 1320, energy }: { tasks: Task[]; occ: Occ[]; day: ISO; /** minutes, or null when planning another day */ now: number | null; wake?: number; bed?: number; energy?: number }): DayPlan {
  const start = Math.ceil(Math.max(wake + 45, now ?? 0) / 15) * 15; const end = bed < 720 ? 1290 : bed - 60;
  const open = gaps(busyOf(occ, tasks), start, end).map((g) => ({ ...g })); const free = open.reduce((a, g) => a + g.to - g.from, 0); const budget = Math.round(free * ((energy ?? 3) <= 2 ? 0.45 : 0.6));
  const placed: Placed[] = []; const left: DayPlan['left'] = []; let used = 0;
  for (const { task, why } of rank(tasks.filter((t) => !t.done && t.at === undefined), day)) {
    const mins = minsOf(task);
    if (used + mins > budget && !(task.pri === 1 && placed.length === 0)) { left.push({ task, why: 'the day is full enough' }); continue; }
    const g = open.find((x) => x.to - x.from >= mins);
    if (!g) { left.push({ task, why: `no free stretch of ${duration(mins)}` }); continue; }
    placed.push({ task, at: g.from, mins, why }); g.from = Math.ceil((g.from + mins + 10) / 5) * 5; used += mins;
  }
  return { placed: placed.sort((a, b) => a.at - b.at), left, free, budget };
}

/** One sentence about what to do now. */
export function whatsNext({ occ, tasks, now, day, h24 }: { occ: Occ[]; tasks: Task[]; now: number; day: ISO; h24?: boolean }): { text: string; taskId?: string } {
  const t = (m: number) => clock(m, h24); const timed = occ.filter((o) => o.ev.start !== undefined).sort((a, b) => a.ev.start! - b.ev.start!);
  const on = timed.find((o) => o.ev.start! <= now && (o.ev.end ?? o.ev.start! + 60) > now); const next = timed.find((o) => o.ev.start! > now);
  if (on) return { text: `You are in ${on.ev.title} until ${t(on.ev.end ?? on.ev.start! + 60)}.${next ? ` Then ${next.ev.title} at ${t(next.ev.start!)}.` : ''}` };
  const room = next ? next.ev.start! - now - 5 : Infinity; const open = tasks.filter((x) => !x.done && (!x.date || x.date <= day));
  const slotted = open.find((x) => x.at !== undefined && x.at <= now + 10 && x.at + minsOf(x) > now); const best = slotted ?? rank(open, day).find((r) => minsOf(r.task) <= room)?.task;
  if (next && room < 15) return { text: `${next.ev.title} starts at ${t(next.ev.start!)}. Get ready for that.` };
  if (best) return { text: next ? `You have ${duration(room)} before ${next.ev.title}. ${best.title} fits (${duration(minsOf(best))}).` : `Nothing fixed for the rest of the day. ${best.title} comes first.`, taskId: best.id };
  return { text: next ? `Next is ${next.ev.title} at ${t(next.ev.start!)}. The time before it is yours.` : 'Nothing left on the list or in the calendar. You can stop.' };
}

export interface Lighter { keep: Task[]; move: { task: Task; to: ISO }[] }
/** A lighter day keeps one important thing and up to two small ones, then spreads the rest over the next few days, emptiest first. */
export function lighten(tasks: Task[], day: ISO, load: (d: ISO) => number): Lighter {
  const r = rank(tasks.filter((t) => !t.done && t.date && t.date <= day), day).map((x) => x.task); const main = r[0]; const small = r.slice(1).filter((t) => minsOf(t) <= 20).slice(0, 2); const keep = [main, ...small].filter(Boolean);
  const counts = new Map([1, 2, 3, 4].map((n) => add(day, n)).filter(inYear).map((d) => [d, load(d)] as const));
  if (!counts.size) return { keep: r, move: [] }; // 31 December: there is no later day to move to
  const move = r.filter((t) => !keep.includes(t)).map((task) => { const to = [...counts].sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1))[0][0]; counts.set(to, counts.get(to)! + 1); return { task, to }; });
  return { keep, move };
}

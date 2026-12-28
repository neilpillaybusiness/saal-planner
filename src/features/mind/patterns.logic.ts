import { add, clock, dow, type ISO } from '@/lib/date';
import type { Check, Habit, Log, LogKinds, Workout } from '@/store/schema';

export interface Day { date: ISO; mood?: number; energy?: number; tags: string[]; sleep?: number; steps?: number; water?: number; read: number; sat: number; screen?: number; lateCaffeine?: boolean; workedOut: boolean; done: Set<string> }
export interface Input { logs: Log[]; checks: Check[]; workouts: Workout[]; habits: Habit[]; today: ISO; stepTarget: number; screenLimit: number; h24?: boolean }

export const sleepHours = (s: { bed: number; wake: number }) => (((s.wake - s.bed) % 1440) + 1440) % 1440 / 60;

/** One record per day that has anything logged. */
export function days({ logs, checks, workouts }: Pick<Input, 'logs' | 'checks' | 'workouts'>): Map<ISO, Day> {
  const out = new Map<ISO, Day>();
  const at = (date: ISO) => { let d = out.get(date); if (!d) out.set(date, (d = { date, tags: [], read: 0, sat: 0, workedOut: false, done: new Set() })); return d; };
  for (const l of logs) {
    const d = at(l.date);
    if (l.kind === 'mood') { const v = l.v as LogKinds['mood']; d.mood = v.mood; d.energy = v.energy; d.tags = v.tags ?? []; }
    else if (l.kind === 'sleep') { const v = l.v as LogKinds['sleep']; if (v.bed !== undefined && v.wake !== undefined) d.sleep = sleepHours(v); }
    else if (l.kind === 'steps') d.steps = (l.v as LogKinds['steps']).n;
    else if (l.kind === 'water') d.water = (l.v as LogKinds['water']).ml;
    else if (l.kind === 'read') d.read = (l.v as LogKinds['read']).mins ?? 0;
    else if (l.kind === 'sit') d.sat = (l.v as LogKinds['sit']).mins ?? 0;
    else if (l.kind === 'screen') d.screen = (l.v as LogKinds['screen']).mins;
    else if (l.kind === 'caffeine') { const v = l.v as LogKinds['caffeine']; d.lateCaffeine = v.cups > 0 && v.last !== undefined ? v.last >= 14 * 60 : v.cups === 0 ? false : undefined; }
  }
  for (const c of checks) if (c.state !== 'skip') at(c.date).done.add(c.habitId);
  for (const w of workouts) at(w.date).workedOut = true;
  return out;
}

export type Outcome = 'mood' | 'energy' | 'sleepNext' | 'habits';
export const OUTCOMES: Record<Outcome, { name: string; unit: string; min: number; lo?: number; hi?: number }> = {
  mood: { name: 'mood', unit: '', min: 0.3, lo: 1, hi: 5 }, energy: { name: 'energy', unit: '', min: 0.3, lo: 1, hi: 5 },
  sleepNext: { name: 'sleep that night', unit: ' hours', min: 0.25 }, habits: { name: 'habits done', unit: '', min: 0.5 },
};
export interface Factor { id: string; name: string; yes: string; no: string; /** short row labels */ a: string; b: string; of: (d: Day) => boolean | undefined; skipHabit?: string }

export function factors(input: Input, all: Map<ISO, Day>): Factor[] {
  const late = clock(14 * 60, input.h24);
  const f: Factor[] = [
    { id: 'sleep', name: 'Sleep of 7 hours or more', yes: 'after 7+ hours of sleep', no: 'after shorter nights', a: '7h+', b: 'Under 7h', of: (d) => (d.sleep === undefined ? undefined : d.sleep >= 7) },
    { id: 'moved', name: 'Moving', yes: 'when you moved', no: 'without a workout or your step target', a: 'Moved', b: 'Did not', of: (d) => d.workedOut || (d.steps ?? 0) >= input.stepTarget },
    { id: 'read', name: 'Reading', yes: 'when you read', no: 'without reading', a: 'Read', b: 'Did not', of: (d) => d.read > 0 },
    { id: 'sat', name: 'Sitting', yes: 'when you sat', no: 'without a sit', a: 'Sat', b: 'Did not', of: (d) => d.sat > 0 },
    { id: 'screen', name: 'Screen time', yes: 'with more screen time than your limit', no: 'within your screen limit', a: 'Over limit', b: 'Within', of: (d) => (d.screen === undefined ? undefined : d.screen > input.screenLimit) },
    { id: 'caffeine', name: `Caffeine after ${late}`, yes: `with caffeine after ${late}`, no: 'without late caffeine', a: `After ${late}`, b: 'None late', of: (d) => d.lateCaffeine },
    { id: 'weekend', name: 'Weekends', yes: 'at the weekend', no: 'on weekdays', a: 'Weekend', b: 'Weekday', of: (d) => dow(d.date) === 0 || dow(d.date) === 6 },
  ];
  for (const h of input.habits.filter((x) => !x.archived)) f.push({
    id: `habit:${h.id}`, name: h.name, yes: `when you did ${h.name}`, no: `when you did not`, a: 'Done', b: 'Not done', skipHabit: h.id,
    of: (d) => (d.date < h.since || (h.days.length && !h.days.includes(dow(d.date))) ? undefined : d.done.has(h.id)),
  });
  for (const tag of new Set([...all.values()].flatMap((d) => d.tags))) f.push({
    id: `tag:${tag}`, name: `Days tagged ${tag}`, yes: `tagged ${tag}`, no: 'without that tag', a: tag, b: 'Other days', of: (d) => (d.mood === undefined ? undefined : d.tags.includes(tag)),
  });
  return f;
}

function value(o: Outcome, d: Day, all: Map<ISO, Day>, today: ISO, skip?: string): number | undefined {
  if (o === 'mood') return d.mood;
  if (o === 'energy') return d.energy;
  if (o === 'sleepNext') return all.get(add(d.date, 1))?.sleep;
  return d.date >= today ? undefined : d.done.size - (skip && d.done.has(skip) ? 1 : 0);
}
export const mean = (a: number[]) => a.reduce((s, n) => s + n, 0) / a.length;
export function cohenD(a: number[], b: number[]): number {
  if (a.length < 2 || b.length < 2) return 0;
  const ma = mean(a); const mb = mean(b);
  const ss = (x: number[], m: number) => x.reduce((s, n) => s + (n - m) ** 2, 0);
  const sd = Math.sqrt((ss(a, ma) + ss(b, mb)) / (a.length + b.length - 2));
  return sd < 1e-9 ? (Math.abs(ma - mb) < 1e-9 ? 0 : Math.sign(ma - mb) * 99) : (ma - mb) / sd;
}
export const MIN_GROUP = 7;
export interface Finding { key: string; factor: Factor; outcome: Outcome; yes: number[]; no: number[]; d: number; sentence: string }
export interface Waiting { factor: Factor; yes: number; no: number; needYes: number; needNo: number }

export function sentence(f: Factor, o: Outcome, yes: number[], no: number[]): string {
  const { name, unit } = OUTCOMES[o]; const n = (x: number[]) => `${x.length} ${x.length === 1 ? 'day' : 'days'}`;
  return `On ${n(yes)} ${f.yes} your ${name} averaged ${mean(yes).toFixed(1)}${unit}. On ${n(no)} ${f.no} it was ${mean(no).toFixed(1)}${unit}.`;
}

export function analyse(input: Input): { findings: Finding[]; waiting: Waiting[]; compared: number } {
  const all = days(input); const past = [...all.values()].filter((d) => d.date <= input.today);
  const findings: Finding[] = []; const waiting: Waiting[] = []; let compared = 0;
  for (const factor of factors(input, all)) {
    for (const outcome of Object.keys(OUTCOMES) as Outcome[]) {
      if (outcome === 'habits' && !input.habits.length) continue;
      const yes: number[] = []; const no: number[] = [];
      for (const d of past) {
        const g = factor.of(d); const v = g === undefined ? undefined : value(outcome, d, all, input.today, factor.skipHabit);
        if (v !== undefined) (g ? yes : no).push(v);
      }
      const short = yes.length < MIN_GROUP || no.length < MIN_GROUP;
      if (outcome === 'mood' && short) waiting.push({ factor, yes: yes.length, no: no.length, needYes: Math.max(0, MIN_GROUP - yes.length), needNo: Math.max(0, MIN_GROUP - no.length) });
      if (short) continue;
      compared++;
      const d = cohenD(yes, no);
      if (Math.abs(d) >= 0.4 && Math.abs(mean(yes) - mean(no)) >= OUTCOMES[outcome].min) findings.push({ key: `${factor.id}/${outcome}`, factor, outcome, yes, no, d, sentence: sentence(factor, outcome, yes, no) });
    }
  }
  findings.sort((a, b) => Math.abs(b.d) - Math.abs(a.d));
  waiting.sort((a, b) => a.needYes + a.needNo - (b.needYes + b.needNo));
  return { findings, waiting, compared };
}

import { add, diff, today, type ISO } from '@/lib/date';
import type { Cycle, Settings } from '@/store/schema';

export type Phase = 'period' | 'follicular' | 'ovulation' | 'luteal' | 'due';
export const PHASES: Record<Phase, { name: string; advice: string }> = {
  period: { name: 'Period', advice: 'Some people find gentle movement, warmth and iron-rich food help; go by how you feel.' },
  follicular: { name: 'After the period', advice: 'Many people notice energy returning around now, though plenty notice no difference.' },
  ovulation: { name: 'Around ovulation', advice: 'This is an estimate from dates alone and can easily be off by several days.' },
  luteal: { name: 'Before the next period', advice: 'Sleep, mood or appetite may shift for some; an easier day is a fair choice.' },
  due: { name: 'Period due', advice: 'Cycles vary. If it is much later than usual, or that worries you, a doctor can help.' },
};
export interface PhaseInfo { phase: Phase; day: number; length: number; predicted: boolean }

const sorted = (cycles: Cycle[]) => cycles.filter((c) => !c.del).sort((a, b) => a.start.localeCompare(b.start));
const gaps = (list: Cycle[]) => list.slice(1).map((c, i) => diff(c.start, list[i].start)).filter((g) => g >= 15 && g <= 60).slice(-6);
const fallback = (s: Pick<Settings, 'cycle'>) => s.cycle?.length || 28;

/** Average of the last six logged cycles; the length in settings until there are two starts. */
export function cycleLength(cycles: Cycle[], settings: Pick<Settings, 'cycle'>): { length: number; from: number } {
  const g = gaps(sorted(cycles));
  return g.length ? { length: Math.round(g.reduce((a, b) => a + b, 0) / g.length), from: g.length } : { length: fallback(settings), from: 0 };
}

/** Next expected start as a range: the average, give or take how much past cycles have varied (2 to 7 days). */
export function nextRange(cycles: Cycle[], settings: Pick<Settings, 'cycle'>): { from: ISO; to: ISO; mid: ISO } | null {
  const list = sorted(cycles); const last = list.at(-1); if (!last) return null;
  const { length } = cycleLength(list, settings); const g = gaps(list);
  const sd = g.length < 2 ? 3 : Math.sqrt(g.reduce((a, x) => a + (x - length) ** 2, 0) / g.length);
  const spread = Math.min(7, Math.max(2, Math.round(sd)));
  const mid = add(last.start, length);
  return { from: add(mid, -spread), mid, to: add(mid, spread) };
}

/** The phase on any date. Null before the first logged start. Dates past today are projections. */
export function phaseOn(date: ISO, cycles: Cycle[], settings: Pick<Settings, 'cycle'>, now: ISO = today()): PhaseInfo | null {
  const list = sorted(cycles);
  let i = -1; for (let k = 0; k < list.length; k++) if (list[k].start <= date) i = k;
  if (i < 0) return null;
  const c = list[i]; const next = list[i + 1];
  const length = next ? diff(next.start, c.start) : cycleLength(list, settings).length;
  let day = diff(date, c.start) + 1; let projected = false;
  if (!next && day > length) {
    if (date <= now) return { phase: 'due', day, length, predicted: false };
    day = ((day - 1) % length) + 1; projected = true;
  }
  const bleed = !projected && c.end ? diff(c.end, c.start) + 1 : settings.cycle?.period || 5;
  const ov = length - 14;
  const phase: Phase = day <= bleed ? 'period' : day < ov - 2 ? 'follicular' : day <= ov + 1 ? 'ovulation' : 'luteal';
  return { phase, day, length, predicted: projected || date > now };
}

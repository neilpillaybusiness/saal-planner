/** Strength sets: reading "bench 60 x 5", what was lifted last time, and personal bests. Pure. */
import type { ISO } from '@/lib/date';
import type { Workout, WSet } from '@/store/schema';
import { LB_PER_KG } from './units';

const EX: [RegExp, string][] = [[/^(?:bench(?: ?press)?|bp|flat bench)$/, 'Bench press'], [/^(?:back )?squats?$/, 'Squat'], [/^(?:dead ?lifts?|dl)$/, 'Deadlift'], [/^(?:rdls?|romanian dead ?lifts?)$/, 'Romanian deadlift'], [/^(?:ohp|overhead press|shoulder press|military press)$/, 'Overhead press'], [/^(?:incline(?: bench)?(?: press)?)$/, 'Incline bench'], [/^(?:(?:barbell |bent over )?rows?)$/, 'Barbell row'], [/^(?:pull ?-?ups?|chin ?-?ups?)$/, 'Pull-up'], [/^(?:push ?-?ups?|press ?-?ups?)$/, 'Push-up'], [/^(?:(?:bicep |dumbbell |db )?curls?)$/, 'Biceps curl'], [/^(?:lat )?pull ?downs?$/, 'Lat pulldown'], [/^leg press(?:es)?$/, 'Leg press'], [/^hip thrusts?$/, 'Hip thrust'], [/^lunges?$/, 'Lunge'], [/^dips?$/, 'Dip'], [/^goblet squats?$/, 'Goblet squat'], [/^front squats?$/, 'Front squat'], [/^(?:tricep |triceps )?(?:push ?downs?|extensions?)$/, 'Triceps pushdown'], [/^lateral raises?$/, 'Lateral raise'], [/^calf raises?$/, 'Calf raise'], [/^sit ?-?ups?$/, 'Sit-up'], [/^planks?$/, 'Plank']];
/** The usual name for an exercise. Words it does not know are kept as typed. */
export const exName = (s: string): string => { const t = s.toLowerCase().replace(/[^\p{L}\s-]/gu, ' ').replace(/\s+/g, ' ').trim(); return EX.find(([r]) => r.test(t))?.[1] ?? t.charAt(0).toUpperCase() + t.slice(1); };
const known = (s: string) => EX.some(([r]) => r.test(s.toLowerCase().replace(/\s+/g, ' ').trim()));

export interface ReadSets { ex: string; sets: WSet[] }
/** "bench 60 x 5", "squat 80kg 3x5", "3x10 goblet squats at 20kg", "bench 60 x 5, 5, 4", "3x12 push-ups". Weights are stored in kilos. */
export function readSets(text: string, units: 'metric' | 'imperial' = 'metric'): ReadSets | null {
  const t = text.toLowerCase().replace(/^(?:i\s+)?(?:did|done|hit|then|and)\s+/, '').replace(/\s+done\b/, '').replace(/×|\*/g, 'x').replace(/\b(?:for|of)\s+(?=\d)/g, 'x ').replace(/\b(\d+)\s*sets?\s*(?:of|x)\s*(\d+)(?:\s*reps?)?/g, '$1x$2').replace(/(\d)\s*reps?\b/g, '$1').replace(/x\s*(\d+)\s+(\d+)\s*sets?$/, 'x $1 x $2').replace(/^(\d+x\d+)\s+(?:on|of)\s+(?:the\s+)?/, '$1 ').replace(/\s+/g, ' ').trim();
  const W = '(\\d+(?:\\.\\d+)?)\\s*(kgs?|kilograms?|kilos?|lbs?|pounds?)?'; const NAME = "([\\p{L}][\\p{L} '-]*?)"; let name = ''; let w: number | undefined; let unit: string | undefined; let sets = 1; let reps: number[] = []; let m: RegExpExecArray | null;
  if ((m = new RegExp(`^${NAME}(?:\\s*@\\s*|\\s+at\\s+|\\s+)${W}(?:\\s+|(?<=[a-z]))(\\d+)\\s*x\\s*(\\d+)$`, 'u').exec(t)) && (m[3] || known(m[1]))) { name = m[1]; w = Number(m[2]); unit = m[3]; sets = Number(m[4]); reps = [Number(m[5])]; } // squat 80kg 3x5
  else if ((m = new RegExp(`^(\\d+)\\s*x\\s*(\\d+)\\s+${NAME}(?:(?:\\s*[@x]\\s*|\\s+(?:at|with)\\s+|\\s+)${W})?$`, 'u').exec(t))) { sets = Number(m[1]); reps = [Number(m[2])]; name = m[3]; w = m[4] ? Number(m[4]) : undefined; unit = m[5]; } // 3x10 goblet squats at 20kg
  else if ((m = new RegExp(`^${NAME}\\s*(\\d+)\\s*x\\s*(\\d+)\\s*(?:@|at)\\s*${W}$`, 'u').exec(t))) { name = m[1]; sets = Number(m[2]); reps = [Number(m[3])]; w = Number(m[4]); unit = m[5]; } // bench 3x5 @ 60
  else if ((m = new RegExp(`^${NAME}(?:\\s*@\\s*|\\s+at\\s+|\\s+)${W}\\s*x\\s*(\\d+)((?:\\s*[,/ ]\\s*\\d+)*)(?:\\s*x\\s*(\\d+))?$`, 'u').exec(t))) { // bench 60 x 5, 5, 4
    name = m[1]; const a = Number(m[2]); const b = Number(m[4]); if (!m[3] && a <= 6 && b >= 6 && !m[6]) { sets = a; reps = [b]; } else { w = a; unit = m[3]; reps = [b, ...(m[5].match(/\d+/g) ?? []).map(Number)]; sets = m[6] ? Number(m[6]) : 1; }
  } else return null;
  if (name.split(' ').length > 3) return null; if (!known(name) && !unit && !/\b(?:rows?|press|curls?|raises?|squats?|pull ?downs?|extensions?|fly|flyes|thrusts?|deadlifts?|crunch(?:es)?|kickbacks?|shrugs?)\b/.test(name)) return null; if (/\b(?:water|coffee|page|step|run|walk)\b/.test(name) || sets < 1 || sets > 20 || reps.some((r) => r < 1 || r > 200) || (w !== undefined && (w < 0.5 || w > 700))) return null;
  const lb = unit ? /^(?:lb|pound)/.test(unit) : units === 'imperial'; const kg = w === undefined ? undefined : Math.round((lb ? w / LB_PER_KG : w) * 100) / 100; const all = reps.length > 1 ? reps : Array.from({ length: sets }, () => reps[0]); const ex = exName(name);
  return { ex, sets: all.map((r) => ({ ex, reps: r, ...(kg === undefined ? {} : { kg }) })) };
}
/** Several exercises in one breath, by the names it knows: "squats 5x5 at 100kg felt heavy leg press 4x12 rdl 3x10". */
export function readManySets(text: string, units: 'metric' | 'imperial' = 'metric'): ReadSets[] {
  const N = '(?:bench(?: press)?|(?:front |goblet |back )?squats?|(?:romanian )?dead ?lifts?|rdls?|ohp|overhead press|shoulder press|incline(?: bench)?(?: press)?|(?:barbell |cable |seated )?rows?|pull ?-?ups?|chin ?-?ups?|push ?-?ups?|(?:bicep |tricep |leg |hamstring )?curls?|(?:lat )?pull ?downs?|leg press|hip thrusts?|lunges?|dips?|(?:lateral |calf )raises?|calves|leg extensions?|sit ?-?ups?)'; const A = '\\d+(?:\\.\\d+)?\\s*(?:kgs?|lbs?)?';
  const re = new RegExp(`\\b${N}\\s+(?:${A}\\s+\\d+\\s*x\\s*\\d+|\\d+\\s*x\\s*\\d+(?:\\s*(?:at|@)\\s*${A})?|${A}\\s*x\\s*\\d+)\\b`, 'gi'); return (text.match(re) ?? []).flatMap((x) => readSets(x.replace(/^calves/i, 'calf raises'), units) ?? []);
}
export const setWords = (s: WSet[], weight: (kg: number) => string) => { const g: { s: WSet; n: number }[] = []; for (const x of s) { const l = g.at(-1); if (l && l.s.kg === x.kg && l.s.reps === x.reps) l.n++; else g.push({ s: x, n: 1 }); } return g.map(({ s: x, n }) => `${x.kg === undefined ? '' : `${weight(x.kg)} `}${n > 1 ? `${n} sets of ${x.reps}` : x.kg === undefined ? `${x.reps} reps` : `for ${x.reps}`}`).join(', '); };

const withSets = (all: Workout[]) => all.filter((w) => w.sets?.length).sort((a, b) => a.date.localeCompare(b.date));
/** The sets of this exercise on the last day it was done before `day`. */
export function lastTime(all: Workout[], ex: string, day: ISO): { date: ISO; sets: WSet[] } | undefined { for (const w of withSets(all).reverse()) if (w.date < day) { const s = w.sets!.filter((x) => x.ex === ex); if (s.length) return { date: w.date, sets: s }; } return undefined; }
/** Heavier wins; at the same weight, more repetitions. Without weight, more repetitions. */
export const beats = (a: WSet, b: WSet) => (a.kg ?? 0) > (b.kg ?? 0) || ((a.kg ?? 0) === (b.kg ?? 0) && a.reps > b.reps);
export interface Best { ex: string; set: WSet; date: ISO }
export function bests(all: Workout[]): Best[] { const m = new Map<string, Best>(); for (const w of withSets(all)) for (const s of w.sets!) { const b = m.get(s.ex); if (!b || beats(s, b.set)) m.set(s.ex, { ex: s.ex, set: s, date: w.date }); } return [...m.values()].sort((a, b) => b.date.localeCompare(a.date) || a.ex.localeCompare(b.ex)); }
/** Is this a new best? The first time an exercise is ever done does not count. */
export const isBest = (all: Workout[], s: WSet, day: ISO) => { const before = withSets(all).filter((w) => w.date < day).flatMap((w) => w.sets!).filter((x) => x.ex === s.ex); return before.length > 0 && before.every((x) => beats(s, x)); };

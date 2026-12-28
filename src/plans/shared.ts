/** Helpers shared by the seven engines. Pure: answers and ctx in, plain data out. */
import { clock } from '@/lib/date';
import { type Answers, type Ctx, type Move, type Option, type PlanDef, type PlanResult, type Question } from './types';

export type Opts = NonNullable<Question['options']>;
/** Shorthand for option lists: [['v', 'Label', 'note?'], ...] */
export const opts = (...rows: [string, string, string?][]): Opts => rows.map(([v, label, note]) => (note ? { v, label, note } : { v, label }));
export const one = (id: string, ask: string, options: Opts, extra: Partial<Question> = {}): Question => ({ id, ask, kind: 'one', options, ...extra });
export const many = (id: string, ask: string, options: Opts, extra: Partial<Question> = {}): Question => ({ id, ask, kind: 'many', options, ...extra });
export const numQ = (id: string, ask: string, min: number, max: number, extra: Partial<Question> = {}): Question => ({ id, ask, kind: 'num', min, max, ...extra });
export const timeQ = (id: string, ask: string, extra: Partial<Question> = {}): Question => ({ id, ask, kind: 'time', ...extra });

/** Drop hidden questions, unknown choices and out-of-range numbers, so engines never see junk. */
export function clean(qs: Question[], raw: Answers): Answers {
  const out: Answers = {};
  for (const q of qs) {
    if (q.when && !q.when(out)) continue;
    const v = raw[q.id];
    if (q.kind === 'one') {
      if (typeof v === 'string' && q.options?.some((o) => o.v === v)) out[q.id] = v;
    } else if (q.kind === 'many') {
      if (Array.isArray(v)) out[q.id] = v.filter((x) => q.options?.some((o) => o.v === x));
    } else if (typeof v === 'number' && Number.isFinite(v)) {
      out[q.id] = q.kind === 'time' ? mod(Math.round(v)) : clamp(v, q.min ?? 0, q.max ?? 1e12);
    } else if (q.kind === 'time' && typeof v === 'string' && /^([01]?\d|2[0-3]):[0-5]\d$/.test(v)) {
      const [h, m] = v.split(':').map(Number);
      out[q.id] = h * 60 + m;
    }
  }
  return out;
}

export const define = (d: PlanDef): PlanDef => ({ ...d, build: (a, ctx) => d.build(clean(d.questions, a), ctx) });

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
export const mod = (n: number, m = 1440) => ((n % m) + m) % m;
export const roundTo = (n: number, step: number) => Math.round(n / step) * step;
/** One decimal at most, without a trailing ".0". */
export const d1 = (n: number) => String(Math.round(n * 10) / 10);
export const big = (n: number) => Math.round(n).toLocaleString('en-US');
export const plural = (n: number, word: string, many_ = `${word}s`) => `${d1(n)} ${d1(n) === '1' ? word : many_}`;
export const join = (xs: string[]) => (xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const at = (min: number, ctx: Ctx) => clock(min, ctx.settings.h24);

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Listed Monday first, which is how people say them. */
export const dayNames = (days: number[]) => (days.length === 7 ? 'every day' : join([...days].sort((a, b) => mod(a - 1, 7) - mod(b - 1, 7)).map((d) => DAY[d])));
export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
/** n days spread across the week with rest between them where the count allows. */
export const spread = (n: number) => [[3], [2, 5], [1, 3, 5], [1, 2, 4, 6], [1, 2, 3, 5, 6], [1, 2, 3, 4, 5, 6], EVERY_DAY][clamp(Math.round(n), 1, 7) - 1];

export const money = (n: number, ctx: Ctx) => {
  const currency = ctx.settings.currency || 'INR';
  const v = Math.round(n);
  try {
    return new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : 'en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(v);
  } catch {
    return `${currency} ${big(v)}`;
  }
};

/** Base points plus every rule that applies. This is the whole scoring function. */
export const score = (base: number, rules: [unknown, number][]) => clamp(Math.round(rules.reduce((s, [on, pts]) => (on ? s + pts : s), base)), 0, 100);

type Loose<T> = T | false | null | undefined | 0 | '';
export const keep = <T>(...xs: Loose<T>[]) => xs.filter(Boolean) as T[];
export const moves = (...xs: Loose<Move>[]) => keep<Move>(...xs).slice(0, 9);

/** Best three, highest first. Ties keep the order the engine listed them in. */
export const rank = (all: Option[], care: string[]): PlanResult => ({
  options: [...all].sort((a, b) => b.score - a.score).slice(0, 3).map((o) => ({ ...o, figures: o.figures.slice(0, 6), moves: o.moves.slice(0, 9) })),
  care,
});

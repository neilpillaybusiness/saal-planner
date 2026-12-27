import { expect } from 'vitest';
import { visible, type Answers, type Ctx, type PlanDef } from '@/plans/types';

export const ctx = (avg: Ctx['avg'] = {}, currency = 'INR'): Ctx => ({
  year: 2027, avg,
  settings: { id: 'me', u: 0, name: 'Test', started: '2027-01-01', theme: 'x', mode: 'light', fontHead: '', fontBody: '', scale: 1, corners: 'soft', density: 'roomy', weekStart: 1, h24: false, units: 'metric', currency, motion: 'calm', off: [], today: [], targets: { water: 2000, sleep: 8, steps: 8000, workouts: 3, read: 20, sit: 10 } },
});

export const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

/** A random but valid answer set, respecting `when` and leaving some optional ones blank. */
export function sample(p: PlanDef, r: () => number): Answers {
  const a: Answers = {};
  for (const q of p.questions) {
    if (q.when && !q.when(a)) continue;
    if (q.optional && r() < 0.3) continue;
    const pick = () => q.options![Math.floor(r() * q.options!.length)].v;
    if (q.kind === 'one') a[q.id] = pick();
    else if (q.kind === 'many') a[q.id] = [...new Set([pick(), ...(r() < 0.5 ? [pick()] : []), ...(r() < 0.2 ? [pick()] : [])])];
    else if (q.kind === 'time') a[q.id] = Math.floor(r() * 96) * 15;
    else {
      const min = q.min ?? 0, max = q.max ?? 100;
      // Money-like fields have huge ceilings, so sample them on a human scale.
      a[q.id] = max > 1e6 ? (r() < 0.1 ? 0 : Math.round(r() * r() * 300000)) : Math.round(min + r() * (max - min));
    }
  }
  expect(Object.keys(a).every((k) => visible(p.questions, a).some((q) => q.id === k))).toBe(true);
  return a;
}


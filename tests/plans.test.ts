import { describe, expect, it } from 'vitest';
import { PLANS } from '@/plans';
import { type Answers, type Domain, type PlanResult } from '@/plans/types';
import { ctx, rng, sample } from './plans-helpers';

const strings = (x: unknown, out: string[] = []): string[] => {
  if (typeof x === 'string') out.push(x);
  else if (typeof x === 'number') expect(Number.isFinite(x)).toBe(true);
  else if (x && typeof x === 'object') Object.values(x).forEach((v) => strings(v, out));
  return out;
};
const AREAS = ['body', 'mind', 'work', 'money', 'love', 'family', 'fun', 'growth'];

function check(res: PlanResult) {
  expect(res.options).toHaveLength(3);
  expect(new Set(res.options.map((o) => o.id)).size).toBe(3);
  expect(res.care.length).toBeGreaterThan(0);
  for (const s of strings(res)) expect(s).not.toMatch(/NaN|undefined|Infinity|\bnull\b|\[object|—|!|\p{Extended_Pictographic}/u);
  res.options.forEach((o, i) => {
    expect(o.score).toBeGreaterThanOrEqual(0);
    expect(o.score).toBeLessThanOrEqual(100);
    if (i) expect(o.score).toBeLessThanOrEqual(res.options[i - 1].score);
    expect(o.figures.length, o.id).toBeGreaterThanOrEqual(3);
    expect(o.figures.length).toBeLessThanOrEqual(6);
    expect(o.moves.length, `${o.id} ${o.moves.map((m) => m.title).join('|')}`).toBeGreaterThanOrEqual(5);
    expect(o.moves.length).toBeLessThanOrEqual(9);
    for (const { add } of o.moves) {
      if (!add) continue;
      if ('days' in add && add.days) {
        expect(add.days.length).toBeGreaterThan(0);
        for (const d of add.days) expect([0, 1, 2, 3, 4, 5, 6]).toContain(d);
      }
      if ('area' in add) expect(AREAS).toContain(add.area);
      if (add.kind === 'event') {
        expect(add.start).toBeGreaterThanOrEqual(0);
        expect(add.start).toBeLessThanOrEqual(1439);
        expect(add.mins).toBeGreaterThan(0);
        expect(Number.isInteger(add.start)).toBe(true);
      }
      if (add.kind === 'budget') expect(add.limit).toBeGreaterThan(0);
      if (add.kind === 'pot') expect(add.target).toBeGreaterThan(0);
      if (add.kind === 'goal') expect(add.steps.length).toBeGreaterThan(0);
      if (add.kind === 'target') expect(add.value).toBeGreaterThanOrEqual(0);
    }
  });
}

const safety: Partial<Record<Domain, (a: Answers, r: PlanResult) => void>> = {
  food(a, r) {
    const text = strings(r).join(' ');
    const flags = (a.flags as string[] | undefined) ?? [];
    const noKcal = a.harm !== 'show' || (typeof a.age === 'number' && a.age < 18) || flags.includes('pregnant');
    if (noKcal) expect(text).not.toMatch(/kcal|calorie/i);
    if (a.harm === 'yes') expect(text).not.toMatch(/\d ?g\b|\bkg\b|litre|deficit/);
    for (const m of r.options.flatMap((o) => o.moves)) {
      const add = m.add;
      if (add?.kind !== 'target') continue;
      if (add.key === 'kcal') {
        expect(add.value).toBeGreaterThanOrEqual(a.sex === 'f' ? 1200 : 1500);
        const h = a.height as number, w = a.weight as number, age = a.age as number;
        const base = 10 * w + 6.25 * h - 5 * age + (a.sex === 'm' ? 5 : a.sex === 'f' ? -161 : -78);
        const tdee = base * ({ desk: 1.35, feet: 1.5, active: 1.7 }[a.activity as string] ?? 1.35) + ((a.exercise as number) ?? 0) * 3;
        expect(add.value).toBeGreaterThanOrEqual(tdee * 0.8 - 10);
        if (w / (h / 100) ** 2 < 18.5) expect(add.value).toBeGreaterThanOrEqual(tdee - 10);
      }
      if (flags.includes('kidney') || flags.includes('heart')) expect(['water', 'protein']).not.toContain(add.key);
    }
  },
  fitness(a, r) {
    if (!((a.cond as string[] | undefined) ?? []).some((c) => c !== 'none')) return;
    const text = r.options.map((o) => strings(o).join(' ')).join(' ');
    expect(text).not.toMatch(/bpm|interval|sprint|tempo|heavy|sets of|\brace\b|long run/i);
  },
  sleep(_, r) {
    for (const o of r.options) for (const m of o.moves) if (m.add?.kind === 'target' && m.add.key === 'sleep') expect(m.add.value).toBeGreaterThanOrEqual(7);
  },
};

describe.each(PLANS.map((p) => [p.domain, p] as const))('%s engine', (domain, plan) => {
  it('has sound questions', () => {
    expect(plan.questions.length).toBeGreaterThanOrEqual(8);
    expect(plan.questions.length).toBeLessThanOrEqual(domain === 'food' ? 16 : 14);
    expect(new Set(plan.questions.map((q) => q.id)).size).toBe(plan.questions.length);
  });

  it('copes with no answers at all', () => check(plan.build({}, ctx())));

  it('holds up over 500 random answer sets', () => {
    const r = rng(domain.length * 977 + 3);
    const mains: string[] = [];
    for (let i = 0; i < 500; i++) {
      const a = sample(plan, r);
      const res = plan.build(a, ctx(i % 2 ? { steps: 2000 + Math.round(r() * 12000) } : {}, i % 3 ? 'INR' : 'USD'));
      check(res);
      safety[domain]?.(a, res);
      if (i < 3) expect(plan.build(a, ctx())).toEqual(plan.build(a, ctx()));
      const m = res.options[0];
      mains.push(JSON.stringify([m.id, m.summary, m.moves.map((x) => x.title)]));
    }
    let differ = 0;
    for (let i = 0; i < 400; i++) if (mains[i] !== mains[i + 100]) differ++;
    expect(differ / 400).toBeGreaterThanOrEqual(0.6);
    // Different answers should not all land on the same kind of plan.
    expect(new Set(mains.map((s) => JSON.parse(s)[0])).size).toBeGreaterThanOrEqual(3);
  }, 30_000); // tens of thousands of checks, slow on a busy machine

  it('every question can change the output', () => {
    const r = rng(41);
    const dead = plan.questions.filter((q) => {
      for (let i = 0; i < 300; i++) {
        const a = sample(plan, r);
        if (q.when && !q.when(a)) continue;
        const b = { ...a, [q.id]: sample({ ...plan, questions: [{ ...q, when: undefined, optional: false }] }, r)[q.id] };
        if (JSON.stringify(plan.build(a, ctx())) !== JSON.stringify(plan.build(b, ctx()))) return false;
      }
      return true;
    });
    expect(dead.map((q) => q.id)).toEqual([]);
  });
});

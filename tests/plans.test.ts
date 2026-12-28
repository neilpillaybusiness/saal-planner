import { describe, expect, it } from 'vitest';
import { PLANS, planOf } from '@/plans';
import { plural } from '@/plans/shared';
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

describe('safety rules across random answers', () => {
  it.each(PLANS.map((p) => [p.domain, p] as const))('%s keeps the limits', (domain, plan) => {
    const r = rng(domain.length * 131 + 9);
    for (let i = 0; i < 1500; i++) {
      const a = sample(plan, r);
      const res = plan.build(a, ctx());
      const text = strings(res).join(' ');
      expect(text).not.toMatch(/guarantee|will definitely|certainly|always works|risk[- ]free|you will lose/i);
      const flags = (a.flags as string[] | undefined) ?? [];
      const adds = res.options.flatMap((o) => o.moves.flatMap((m) => (m.add ? [m.add] : [])));
      if (domain === 'food') {
        const noCut = flags.some((f) => ['heart', 'kidney', 'diabetes', 'pregnant', 'feeding', 'eating'].includes(f)) || typeof a.age !== 'number' || a.age < 18 || a.age >= 65;
        if (noCut) expect(text).not.toMatch(/gentle cut|Likely change [^.]*a week|less \d+/);
        if (a.harm !== 'show' || flags.includes('eating')) expect(text).not.toMatch(/kcal|Protein a day|\d g protein|Water a day/);
        if (a.aim === 'lose') expect(text).not.toMatch(/small surplus|, plus \d/);
      }
      if (domain === 'fitness') {
        for (const o of res.options) {
          const days = new Set(o.moves.flatMap((m) => (m.add?.kind === 'event' ? m.add.days : [])));
          expect(days.size, o.id).toBeLessThanOrEqual((a.days as number) ?? 3);
        }
        expect(text).not.toMatch(/10% a week|Protein to support/);
      }
      if (domain === 'money') {
        const income = (a.kind === 'irregular' && typeof a.low === 'number' ? Math.min(a.low, (a.income as number) ?? a.low) : a.income) as number | undefined;
        const unknown = typeof a.fixed !== 'number' || typeof a.needs !== 'number' || income === undefined;
        const short = !unknown && (a.fixed as number) + (a.needs as number) >= (a.kind === 'irregular' && typeof a.low !== 'number' ? income! * 0.75 : income!);
        if (unknown || short) {
          expect(text).not.toMatch(/auto-transfer|auto-pay|automatic/i);
          expect(adds.map((x) => ('title' in x ? x.title : '')).join(' ')).not.toMatch(/transfer/i);
        }
      }
    }
  }, 30_000);
});

describe('reviewed findings stay fixed', () => {
  const food = (a: Answers) => planOf('food').build(a, ctx());
  const all = (r: PlanResult) => strings(r).join(' ');
  const moves = (r: PlanResult) => r.options.flatMap((o) => o.moves);
  const value = (r: PlanResult, label: string) => r.options[0].figures.find((f) => f.label === label)?.value;
  const small = { aim: 'lose', harm: 'show', sex: 'f', age: 40, height: 150, weight: 80, activity: 'desk', exercise: 0 };

  it('food: never a surplus or a floor number for someone under the floor', () => {
    const r = food({ ...small, age: 90, height: 140, weight: 40 });
    expect(moves(r).some((m) => m.add?.kind === 'target' && m.add.key === 'kcal')).toBe(false);
    expect(all(r)).not.toMatch(/plus \d/);
  });
  it('food: no deficit with heart, diabetes, eating history or over 65', () => {
    for (const extra of [{ flags: ['heart'] }, { flags: ['diabetes'] }, { flags: ['eating'] }, { age: 70 }]) expect(all(food({ ...small, ...extra }))).not.toMatch(/gentle cut/);
    expect(all(food(small))).toMatch(/gentle cut/);
  });
  it('food: no protein or water amounts when not counting or age unknown', () => {
    for (const a of [{ harm: 'skip', age: 30, weight: 70 }, { harm: 'show', weight: 30 }]) expect(all(food(a))).not.toMatch(/Protein a day|Water a day/);
  });
  it('food: training is counted once when active, and only heavy bodies are adjusted', () => {
    const base = { harm: 'show', age: 30, sex: 'm', height: 175, weight: 70.4, activity: 'active' };
    expect(value(food({ ...base, exercise: 0 }), 'Energy a day')).toBe(value(food({ ...base, exercise: 120 }), 'Energy a day'));
    expect(all(food(base))).not.toMatch(/adjusted weight/);
  });
  it('sleep: many cups, shifts, short sleep, early waking', () => {
    const sleep = (a: Answers) => planOf('sleep').build(a, ctx());
    expect(moves(sleep({ cups: 12, lastCup: 420 })).some((m) => /Cut down to 4 cups/.test(m.title))).toBe(true);
    expect(moves(sleep({ cups: 3, lastCup: 420, life: ['preg'] })).some((m) => /Under 200 mg of caffeine/.test(m.title))).toBe(true);
    const shift = moves(sleep({ life: ['shift'], trouble: 'irregular' }));
    expect(shift.some((m) => /seven days a week|^In bed by/.test(m.title) || m.add?.kind === 'event')).toBe(false);
    expect(sleep({ wakeWork: 420, bed: 0, latency: 180, wakes: 10 }).care.join(' ')).toMatch(/very little sleep/);
    expect(all(sleep({ trouble: 'early' }))).toMatch(/waking too early is the problem/);
    expect(sleep({ life: ['teen'] }).options[0].moves.find((m) => m.add?.kind === 'target' && m.add.key === 'sleep')?.add).toMatchObject({ value: 9 });
  });
  it('words: one decimal rounding keeps the singular', () => expect(plural(1.04, 'word')).toBe('1 word'));

  const money = (a: Answers) => planOf('money').build(a, ctx());
  it('money: zero is not blank, and one cost is not a budget', () => {
    expect(value(money({ kind: 'irregular', income: 50000, low: 0, fixed: 20000, needs: 10000 }), 'Gap each month')).toBe('₹30,000');
    expect(all(money({ income: 50000, needs: 5000 }))).not.toMatch(/Safe to set aside|automatic/);
  });
  it('money: irregular saving once a month, honest debt and date wording', () => {
    const irr = all(money({ kind: 'irregular', income: 50000, fixed: 20000, needs: 5000 }));
    expect(irr).not.toMatch(/day money lands/);
    const debt = all(money({ income: 50000, fixed: 20000, needs: 5000, debt: 'high', owed: 400000 }));
    expect(debt).not.toMatch(/on top of minimums/);
    expect(all(money({ income: 60000, fixed: 20000, needs: 10000, aim: 'save', goalAmt: 500000 }))).not.toMatch(/Move the date/);
    expect(all(money({ income: 20000, fixed: 20000, needs: 5000, track: 'never' }))).not.toMatch(/auto-pay|auto-transfer/);
    expect(all(money({ income: 50000, fixed: 20000, needs: 5000 }))).not.toMatch(/without guilt/);
  });

  const fit = (a: Answers) => planOf('fitness').build(a, ctx());
  it('fitness: no race promise without the time, and sessions respected', () => {
    const r = fit({ aim: 'half', weeks: 4, days: 1, mins: '20', exp: 'new' });
    const run = r.options.find((o) => o.id === 'run-half')!;
    expect(strings(run).join(' ')).not.toMatch(/finish rather than race|Complete the/);
    for (const m of run.moves) if (m.add?.kind === 'event') expect(m.add.mins).toBeLessThanOrEqual(20);
  });
  it('fitness: emergencies, age figures, joints and honest durations', () => {
    expect(fit({ cond: ['heart'] }).options[0].moves.map((m) => m.detail).join(' ')).toMatch(/emergency services/);
    expect(all(fit({ age: 14, aim: 'move', days: 6 }))).toMatch(/60 minutes a day/);
    expect(all(fit({ sore: ['knees'] }))).toMatch(/two weeks/);
    expect(all(fit({ days: 1 }))).not.toMatch(/Two booked|Two fixed/);
    const home = fit({ days: 3, mins: '30', place: 'none' }).options.find((o) => o.id === 'home')!;
    expect(home.figures[0].value).toBe('60 minutes');
  });
});

describe('second review findings stay fixed', () => {
  const run = (d: Parameters<typeof planOf>[0], a: Answers) => planOf(d).build(a, ctx());
  const text = (r: PlanResult) => strings(r).join(' ');
  const base = { harm: 'show', age: 30, height: 175, weight: 70, activity: 'desk' };

  it('food: no surplus where a doctor should set the change', () => {
    for (const flag of ['diabetes', 'heart']) expect(text(run('food', { ...base, sex: 'm', aim: 'muscle', flags: [flag] }))).not.toMatch(/small surplus|, plus \d/);
    expect(text(run('food', { ...base, sex: 'm', aim: 'muscle' }))).toMatch(/small surplus/);
  });
  it('food: says when weight is below the healthy range, and when sex was not given', () => {
    expect(text(run('food', { ...base, aim: 'lose', weight: 50 }))).toMatch(/below the healthy range/);
    expect(text(run('food', base))).toMatch(/sex not given/);
  });
  it('food: the sum does not claim minutes are added for active people', () => {
    expect(text(run('food', { ...base, activity: 'active', exercise: 60 }))).toMatch(/already counts daily training/);
  });
  it('fitness: a race plan states what it assumes, and one day never means three runs', () => {
    expect(run('fitness', { aim: 'half', exp: 'regular', days: 3, mins: '60', weeks: 12 }).care.join(' ')).toMatch(/assumes you can already run/);
    expect(text(run('fitness', { aim: 'run5k', days: 1, mins: '30' }))).not.toMatch(/three times in one week/);
  });
  it('fitness: a run does not lead for someone who would rather not run, but stays listed', () => {
    for (const aim of ['run5k', 'run10k', 'half']) for (let days = 2; days <= 6; days++) for (const mins of ['20', '30', '45', '60']) for (const exp of ['new', 'some', 'regular']) {
      const ids = run('fitness', { aim, days, mins, exp, weeks: 30, hate: ['running'] }).options.map((o) => o.id);
      expect(ids.indexOf(`run-${aim}`), `${aim} ${days} ${mins} ${exp}`).toBeGreaterThan(0);
    }
  });
  it('money: the monthly wage is a task, not a four-week Monday event', () => {
    const r = run('money', { kind: 'irregular', income: 50000, fixed: 20000, needs: 5000 });
    expect(r.options.flatMap((o) => o.moves).some((m) => m.add?.kind === 'event' && /wage/i.test(m.add.title))).toBe(false);
  });
  it('sleep: states the pregnancy limit in milligrams, and never moves bedtime more than 20 minutes at once', () => {
    expect(text(run('sleep', { life: ['preg'], cups: 2, lastCup: 540, wakeWork: 420, bed: 1380 }))).toMatch(/Under 200 mg/);
    const r = run('sleep', { life: ['none'], wakeWork: 420, bed: 210, latency: 30 }); const times = (r.options.find((o) => o.stages && o.stages.some((x) => /In bed by/.test(x.what)))?.stages ?? []).length;
    expect(times === 0 || times >= 15).toBe(true); expect(text(run('sleep', { life: ['shift'], wakeWork: 420, bed: 1380 }))).not.toMatch(/Dark glasses on the way home,/);
  });
  it('money: orders no transfer on a shortfall, and never caps food below what they said they need', () => {
    expect(text(run('money', { kind: 'irregular', income: 3000, low: 0, fixed: 1000, needs: 500, savings: 0, debt: 'none' }))).toMatch(/move nothing else/);
    const caps = run('money', { kind: 'fixed', income: 1000, fixed: 300, needs: 500, debt: 'none', aim: 'runout', track: 'daily' }).options.flatMap((o) => o.moves).filter((m) => m.add?.kind === 'budget' && m.add.cat === 'Food'); expect(caps).toEqual([]);
  });
});

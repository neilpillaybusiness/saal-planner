import { describe, expect, it } from 'vitest';
import { planOf } from '@/plans';
import { funnel } from '@/plans/business';
import { postsFor } from '@/plans/content';
import { maxHr, runBuild, stepNext, weekVolume, liftSessions } from '@/plans/fitness';
import { mifflin } from '@/plans/food';
import { cushionMonths, payoffMonths, split } from '@/plans/money';
import { clean } from '@/plans/shared';
import { bedFor, caffeineLeft, gap, midpoint, shiftStages } from '@/plans/sleep';
import { ctx } from './plans-helpers';

const main = (d: Parameters<typeof planOf>[0], a: Record<string, string | string[] | number>) => planOf(d).build(a, ctx()).options[0];
const all = (d: Parameters<typeof planOf>[0], a: Record<string, string | string[] | number>) => planOf(d).build(a, ctx()).options;
const target = (d: Parameters<typeof planOf>[0], a: Record<string, string | string[] | number>, key: string) => {
  for (const o of all(d, a)) for (const m of o.moves) if (m.add?.kind === 'target' && m.add.key === key) return m.add.value;
  return undefined;
};

describe('formulas', () => {
  it('Mifflin-St Jeor', () => {
    expect(mifflin(72, 175, 34, 'm')).toBe(1648.75);
    expect(mifflin(60, 165, 30, 'f')).toBe(1320.25);
  });
  it('food target: 20% or 500 at most, never under the floor', () => {
    const base = { aim: 'lose', harm: 'show', sex: 'm', age: 34, height: 175, weight: 72, activity: 'desk', exercise: 0 };
    // 1648.75 × 1.35 = 2225.8, rounded 2230. 20% is 446, so 1790.
    expect(target('food', base, 'kcal')).toBe(1790);
    expect(target('food', { ...base, sex: 'f', height: 150, weight: 45, age: 60 }, 'kcal')).toBeGreaterThanOrEqual(1200);
    expect(target('food', { ...base, harm: 'yes' }, 'kcal')).toBeUndefined();
    expect(target('food', { ...base, age: 16 }, 'kcal')).toBeUndefined();
  });
  it('water: 30 ml a kg, the same as setup plus exercise and heat', () => {
    // 70 × 30 = 2100, + 700 for an hour, + 500 heat = 3300.
    expect(target('food', { weight: 70, exercise: 60, climate: 'hot', harm: 'show', age: 30 }, 'water')).toBe(3300);
  });
  it('heart rate and run build', () => {
    expect(maxHr(40)).toBe(180);
    const b = runBuild(60, 100, 10);
    expect(b.slice(0, 5)).toEqual([60, 66, 72, 57, 79]);
    expect(b[9]).toBeLessThan(Math.max(...b));
    let top = b[0];
    for (const w of b.slice(1)) { expect(w).toBeLessThanOrEqual(Math.max(top, Math.floor(top * 1.1))); top = Math.max(top, w); }
  });
  it('steps and weekly volume', () => {
    expect(stepNext(4200, 8000)).toBe(5000);
    expect(stepNext(9100, 8000)).toBe(9000);
    const s = liftSessions({ place: 'gym', sore: [], mins: 30, lowImpact: false, exp: 'new' }, [2, 5]);
    // A: squat, press, row, hinge, core. B: hinge, row, squat, press, single leg. 3 sets, one day each.
    expect(weekVolume(s, 3)).toEqual({ Legs: 9, Push: 6, Pull: 6, Hips: 6, Core: 3 });
  });
  it('sleep times across midnight', () => {
    expect(bedFor(420, 8, 20)).toBe(1360); // 7:00 less 8h20 is 22:40
    expect(midpoint(1380, 420)).toBe(180);
    expect(midpoint(60, 540)).toBe(300);
    expect(gap(30, 1410)).toBe(-60);
    expect(caffeineLeft(10)).toBe(0.25);
    const s = shiftStages(30, 1380, ctx());
    expect(s).toHaveLength(5);
    expect(s[0]).toEqual({ when: 'Days 1 to 3', what: 'In bed by 12:10am.' });
    expect(s[4].what).toBe('In bed by 11pm.');
  });
  it('sleep figures use their numbers', () => {
    const o = main('sleep', { wakeWork: 420, wakeFree: 540, bed: 1440 - 30, bedFree: 60, latency: 20, wakes: 2 });
    expect(o.figures.find((f) => f.label === 'Weekend time shift')?.value).toBe('1h 45m');
    expect(o.figures.find((f) => f.label === 'Time asleep on work nights')?.value).toBe('6h 40m');
  });
  it('money', () => {
    expect(split(40)).toEqual({ needs: 50, wants: 30, save: 20 });
    expect(split(70)).toEqual({ needs: 70, wants: 18, save: 12 });
    expect(cushionMonths('stable', 0, false)).toBe(3);
    expect(cushionMonths('shaky', 3, true)).toBe(8);
    expect(payoffMonths(12000, 0, 1000)).toBe(12);
    expect(payoffMonths(10000, 0.3, 1000)).toBe(12);
    expect(payoffMonths(100000, 0.3, 2000)).toBeUndefined();
    const o = main('money', { kind: 'fixed', income: 100000, fixed: 40000, needs: 20000, job: 'stable', deps: 0, aim: 'cushion', track: 'weekly' });
    expect(o.figures.find((f) => f.label === 'Emergency fund')?.value).toBe('₹1,80,000');
    expect(o.figures.find((f) => f.label === 'Safe to set aside a month')?.value).toBe('₹16,000');
  });
  it('money is honest when needs exceed income', () => {
    const r = planOf('money').build({ income: 20000, fixed: 18000, needs: 9000 }, ctx());
    expect(r.options[0].moves[0].title).toBe('Pay in this order');
    expect(r.care[0]).toMatch(/higher than income/);
    for (const o of r.options) for (const m of o.moves) expect(m.add?.kind).not.toBe('pot');
  });
  it('funnel backwards', () => {
    expect(funnel(100000, 15000, 0.25, 0.15)).toEqual({ sales: 7, talks: 28, reach: 187, reachWeek: 44 });
  });
  it('posts from hours', () => {
    expect(postsFor(3, 45)).toBe(3);
    expect(postsFor(1, 300)).toBe(0);
  });
  it('hidden and junk answers are ignored', () => {
    const q = planOf('money').questions;
    expect(clean(q, { kind: 'fixed', low: 5000, debt: 'none', owed: 9, income: NaN, aim: 'nope' })).toEqual({ kind: 'fixed', debt: 'none' });
  });
});

describe('safety and shape', () => {
  it('gentle only with a heart condition', () => {
    const o = all('fitness', { aim: 'run10k', days: 4, mins: '45', cond: ['heart'], age: 50 });
    expect(o.every((x) => x.id.startsWith('gentle'))).toBe(true);
  });
  it('names the doctor for snoring and CBT-I for long insomnia', () => {
    const care = planOf('sleep').build({ snore: 'yes', since: 'long', trouble: 'falling' }, ctx()).care.join(' ');
    expect(care).toMatch(/apnoea/);
    expect(care).toMatch(/CBT-I/);
  });
  it('respects dislikes and days', () => {
    expect(main('business', { stage: 'first', type: 'service', hate: ['cold'], lead: ['referrals'] }).id).toBe('referrals');
    for (const m of main('business', { days: ['6'], time: 'evening' }).moves) if (m.add?.kind === 'event') expect(m.add.days).toEqual([6]);
  });
  it('goal: partner and child goals need one', () => {
    const titles = all('goal', { low: ['family', 'love'], matters: 'family', kids: 'no', partner: 'no', hours: 3 }).map((o) => o.name).join(' ');
    expect(titles).not.toMatch(/child|partner|date night/i);
  });
});

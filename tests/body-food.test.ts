import { describe, expect, it } from 'vitest';
import { deal, pool, suggest, suits, totals, type Idea } from '../src/features/body/food';
import type { Meal } from '../src/store/schema';

const idea = (n: string, diet: Idea['diet'], mins = 10): Idea => ({ n, slot: 'lunch', kcal: 300, p: 10, diet, mins, what: '' });
const meal = (name: string, extra: Partial<Meal> = {}): Meal => ({ id: name, u: 1, date: '2027-01-01', slot: 'lunch', name, ...extra });

describe('food', () => {
  it('respects diet and time', () => {
    expect(suits('vegan', 'veg')).toBe(true);
    expect(suits('egg', 'veg')).toBe(false);
    expect(pool([idea('a', 'vegan'), idea('b', 'nonveg'), idea('c', 'veg', 40)], { slot: 'lunch', diet: 'veg', mins: 20 }).map((i) => i.n)).toEqual(['a']);
  });
  it('deals three new options each round', () => {
    const list = [1, 2, 3, 4, 5, 6, 7];
    const a = deal(list, 5, 0); const b = deal(list, 5, 1);
    expect(a).toHaveLength(3);
    expect(b.some((x) => a.includes(x))).toBe(false);
  });
  it('suggests their own meals first and does not repeat names', () => {
    const out = suggest('dal', [meal('Dal rice')], [], [idea('Dal rice', 'veg'), idea('Dal tadka', 'veg')], []);
    expect(out.map((s) => [s.name, s.from])).toEqual([['Dal rice', 'yours'], ['Dal tadka', 'ideas']]);
    expect(suggest('d', [meal('Dal')], [], [], [])).toEqual([]);
  });
  it('never turns missing numbers into zero', () => {
    expect(totals([meal('a')]).kcal.total).toBeUndefined();
    expect(totals([meal('a'), meal('b', { kcal: 200 })]).kcal).toEqual({ total: 200, counted: 1 });
  });
});

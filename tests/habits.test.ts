import { describe, expect, it } from 'vitest';
import { checkMap, isDue, lastDue, moved, rate, recentRun, stepCell } from '../src/features/habits/habits.logic';
import type { Check, Habit } from '../src/store/schema';

const h = (p: Partial<Habit> = {}): Habit => ({ id: 'a', u: 0, name: 'Walk', days: [], area: 'body', slot: 1, order: 0, since: '2027-01-01', ...p });
const cm = (...rows: [string, Check['state']][]) => checkMap(rows.map(([date, state]) => ({ id: `a:${date}`, u: 0, habitId: 'a', date, state })));

describe('isDue', () => {
  it('respects weekdays and the start date', () => {
    const mon = h({ days: [1] });
    expect(isDue(mon, '2027-01-04')).toBe(true);
    expect(isDue(mon, '2027-01-05')).toBe(false);
    expect(isDue(h(), '2026-12-31')).toBe(false);
  });
});
describe('rate', () => {
  it('counts done and tiny, leaves skips out', () => {
    expect(rate(h(), cm(['2027-01-01', 'done'], ['2027-01-02', 'tiny'], ['2027-01-03', 'skip']), '2027-01-01', '2027-01-04')).toEqual({ done: 2, due: 3 });
  });
  it('caps weekly habits at the target per week', () => {
    const w = h({ per: 3 });
    const c = cm(['2027-01-01', 'done'], ['2027-01-02', 'done'], ['2027-01-03', 'done'], ['2027-01-04', 'done'], ['2027-01-08', 'done']);
    expect(rate(w, c, '2027-01-01', '2027-01-14')).toEqual({ done: 4, due: 6 });
  });
  it('asks for a share of the target in a part week', () => {
    expect(rate(h({ per: 3, since: '2027-01-13' }), cm(), '2027-01-01', '2027-01-14').due).toBe(1);
  });
});
describe('lastDue', () => {
  it('ignores today until it has a sticker', () => {
    expect(lastDue(h(), cm(['2027-01-01', 'done']), '2027-01-02')).toEqual({ done: 1, due: 1 });
  });
  it('takes only the last n due days', () => {
    expect(lastDue(h(), cm(['2027-01-05', 'done']), '2027-01-05', 3)).toEqual({ done: 1, due: 3 });
  });
});
describe('recentRun', () => {
  it('is not broken by skips or days off', () => {
    const c = cm(['2027-01-01', 'done'], ['2027-01-02', 'skip'], ['2027-01-03', 'tiny']);
    expect(recentRun(h(), c, '2027-01-04')).toEqual({ length: 2, unit: 'day', end: '2027-01-03' });
    expect(recentRun(h({ days: [1] }), cm(['2027-01-04', 'done'], ['2027-01-11', 'done']), '2027-01-13').length).toBe(2);
  });
  it('reports the earlier run after a gap', () => {
    expect(recentRun(h(), cm(['2027-01-01', 'done'], ['2027-01-02', 'done']), '2027-01-09')).toEqual({ length: 2, unit: 'day', end: '2027-01-02' });
  });
  it('counts weeks for weekly habits', () => {
    const c = cm(['2027-01-02', 'done'], ['2027-01-09', 'done']);
    expect(recentRun(h({ per: 1 }), c, '2027-01-14')).toMatchObject({ length: 2, unit: 'week' });
  });
});
describe('moved', () => {
  it('moves without mutating and stops at the ends', () => {
    const l = [{ id: 'a' }, { id: 'b' }];
    expect(moved(l, 'b', -1).map((x) => x.id)).toEqual(['b', 'a']);
    expect(moved(l, 'a', -1)).toBe(l);
    expect(l[0].id).toBe('a');
  });
});

describe('stepCell', () => {
  it('stops at the newest day that can hold a sticker', () => {
    const dates = ['2027-01-01', '2027-01-02', '2027-01-03'];
    expect(stepCell([0, 0], [0, 1], 2, dates, '2027-01-01')).toEqual([0, 0]);
    expect(stepCell([0, 0], [1, 1], 2, dates, '2027-01-02')).toEqual([1, 1]);
  });
});

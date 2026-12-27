import { describe, expect, it } from 'vitest';
import { pace, progress, quarters, wheelNotes, type G } from '../src/features/goals/goals.logic';
import { defaultWeek, moveDate, sleepHours, weekStats } from '../src/features/goals/review.logic';
import type { Area, Task } from '../src/store/schema';

const goal = (p: Partial<G> = {}): G => ({ id: 'g', u: 0, title: 't', area: 'body', year: 2027, steps: [], order: 0, due: '2027-12-31', ...p });
const steps = (done: number, n: number) => Array.from({ length: n }, (_, i) => ({ id: String(i), text: 's', done: i < done ? (1 as const) : undefined }));

describe('progress', () => {
  it('uses the number when there is one, including downwards', () => {
    expect(progress(goal({ steps: steps(1, 2), metric: { unit: 'kg', from: 80, to: 70, now: 78 } }))!.share).toBeCloseTo(0.2);
  });
  it('falls back to steps, and is null with neither', () => {
    expect(progress(goal({ steps: steps(1, 4) }))!.share).toBe(0.25);
    expect(progress(goal())).toBeNull();
  });
});
describe('pace', () => {
  it('says behind, on and ahead with the working', () => {
    const behind = pace(goal({ steps: steps(0, 4) }), '2027-04-01')!;
    expect(behind.text).toBe('Behind by about 13 weeks');
    expect(behind.how).toContain('0 of 4 steps');
    expect(pace(goal({ steps: steps(2, 4) }), '2027-07-02')!.state).toBe('on');
    expect(pace(goal({ steps: steps(4, 4) }), '2027-07-02')!.state).toBe('ahead');
  });
  it('counts from the day the goal was started', () => {
    expect(pace(goal({ since: '2027-07-01', steps: steps(0, 4) }), '2027-07-05')!.state).toBe('on');
  });
  it('handles past dates and next year', () => {
    expect(pace(goal({ due: '2027-02-01', steps: steps(0, 1) }), '2027-03-01')!.state).toBe('late');
    expect(pace(goal({ steps: steps(0, 1) }), '2026-12-27')!.state).toBe('waiting');
  });
});
it('sorts goals into quarters', () => {
  const q = quarters([goal({ due: '2027-11-01' }), goal({ due: '2027-02-01' }), goal({ due: undefined })], 2027);
  expect(q.map((x) => x.length)).toEqual([1, 0, 0, 1]);
});
it('finds the lowest area and the biggest change', () => {
  const a = { body: 5, fun: 3, work: 8 } as Record<Area, number>;
  expect(wheelNotes(a, { body: 5, fun: 4, work: 5 } as Record<Area, number>, ['body', 'fun', 'work'])).toEqual({ low: 'fun', change: { area: 'work', by: 3 } });
});
describe('weekly review', () => {
  it('sleeps across midnight', () => expect(sleepHours(23 * 60, 7 * 60)).toBe(8));
  it('picks the week that is ending', () => {
    expect(defaultWeek('2026-12-21', '2026-12-27')).toBe('2026-12-21');
    expect(defaultWeek('2026-12-28', '2026-12-29')).toBe('2026-12-21');
  });
  it('moves left over tasks forward, never into the past', () => {
    expect(moveDate('2026-12-21', '2026-12-27')).toBe('2026-12-28');
    expect(moveDate('2026-12-14', '2026-12-27')).toBe('2026-12-27');
  });
  it('counts only that week', () => {
    const task = (date: string, done?: 1): Task => ({ id: date, u: 0, title: 't', date, done, pri: 1, order: 0 });
    const s = weekStats({ events: [], tasks: [task('2027-01-04', 1), task('2027-01-05'), task('2027-01-12')], habits: [], checks: [], logs: [], workouts: [], tx: [] }, '2027-01-04', '2027-01-10');
    expect([s.tasksDone, s.tasksOpen.length, s.sleep, s.spent]).toEqual([1, 1, undefined, undefined]);
  });
});

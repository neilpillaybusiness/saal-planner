import { describe, expect, it } from 'vitest';
import { gaps, lighten, planDay, rank, whatsNext } from '@/features/today/brain';
import { occurrences } from '@/lib/recur';
import type { Event, Task } from '@/store/schema';
const D = '2027-01-04';
const task = (id: string, p: Partial<Task> = {}): Task => ({ id, u: 1, title: id, pri: 2, order: 0, date: D, ...p });
const ev = (title: string, start: number, end: number): Event => ({ id: title, u: 1, title, date: D, start, end, cat: 'work' });
describe('gaps', () => {
  it('leaves a breather around fixed plans', () => expect(gaps([{ from: 600, to: 660 }], 540, 720)).toEqual([{ from: 540, to: 590 }, { from: 670, to: 720 }]));
  it('handles overlapping plans', () => expect(gaps([{ from: 600, to: 700 }, { from: 620, to: 640 }], 600, 800)).toEqual([{ from: 710, to: 800 }]));
});
describe('rank', () => {
  it('puts a must before a late should, and says why', () => { const r = rank([task('late', { date: '2027-01-01' }), task('must', { pri: 1 })], D); expect(r.map((x) => x.task.id)).toEqual(['must', 'late']); expect(r[1].why).toContain('3 days late'); });
});
describe('planDay', () => {
  const occ = occurrences([ev('call', 600, 660)], D, D);
  it('never overlaps fixed plans or itself and stays inside its budget', () => {
    const p = planDay({ tasks: Array.from({ length: 14 }, (_, i) => task(`t${i}`, { mins: 60, order: i })), occ, day: D, now: null });
    expect(p.placed.reduce((a, x) => a + x.mins, 0)).toBeLessThanOrEqual(p.budget); expect(p.left.length).toBeGreaterThan(0);
    for (const x of p.placed) expect(x.at + x.mins <= 600 || x.at >= 660).toBe(true);
    for (let i = 1; i < p.placed.length; i++) expect(p.placed[i].at).toBeGreaterThanOrEqual(p.placed[i - 1].at + p.placed[i - 1].mins);
  });
  it('plans less on a low day', () => expect(planDay({ tasks: [], occ, day: D, now: null, energy: 1 }).budget).toBeLessThan(planDay({ tasks: [], occ, day: D, now: null }).budget));
  it('has nothing to offer late at night', () => expect(planDay({ tasks: [task('a')], occ, day: D, now: 1300 }).placed).toEqual([]));
});
describe('whatsNext', () => {
  const occ = occurrences([ev('Team call', 600, 660)], D, D);
  it('knows when you are in something', () => expect(whatsNext({ occ, tasks: [], now: 610, day: D }).text).toBe('You are in Team call until 11am.'));
  it('suggests something that fits before the next plan', () => expect(whatsNext({ occ, tasks: [task('big', { pri: 1, mins: 120 }), task('small', { mins: 20 })], now: 540, day: D }).taskId).toBe('small'));
  it('lets you stop', () => expect(whatsNext({ occ: [], tasks: [], now: 540, day: D }).text).toContain('You can stop'));
});
describe('lighten', () => {
  it('keeps one main and two small, spreads the rest', () => {
    const r = lighten([task('a', { pri: 1 }), task('b', { mins: 10 }), task('c', { mins: 10 }), task('d', { mins: 90 }), task('e', { mins: 90 })], D, (d) => (d === '2027-01-05' ? 5 : 0));
    expect(r.keep.map((t) => t.id)).toEqual(['a', 'b', 'c']); expect(r.move.map((m) => m.to)).toEqual(['2027-01-06', '2027-01-07']);
  });
});

import { describe, expect, it } from 'vitest';
import { defaultWeek, moveDate } from '@/features/goals/review.logic';
import { parseAmount } from '@/features/money/csv.logic';
import { extractSteps } from '@/features/mind/steps.logic';
import { blankAnswers, buildSetup } from '@/features/setup/setup.logic';
import { gaps, lighten } from '@/features/today/brain';
import { strip, weeks } from '@/features/work/work.logic';
import { dueOf, FIRST, inYear, LAST, spanOf, weekIn } from '@/lib/date';
import { entryInYear } from '@/lib/parse';
import type { Task } from '@/store/schema';
import { getOne, put, patch } from '@/store/store';
const task = (id: string): Task => ({ id, u: 1, title: id, pri: 1, mins: 45, order: 0, date: LAST });

describe('nothing leaves 2027', () => {
  it('opens on the first partial week, never on December 2026', () => {
    expect(defaultWeek('2026-12-28', FIRST)).toBe('2026-12-28'); expect(spanOf('2026-12-28')).toBe('1 to 3 Jan'); expect(spanOf('2027-12-27')).toBe('27 to 31 Dec'); expect(spanOf('2027-06-28')).toBe('28 Jun to 4 Jul'); expect(weekIn('2026-12-21')).toEqual([]);
    expect(weeks(FIRST)).toEqual(['2026-12-28']); expect(weeks('2027-02-10')).toHaveLength(7);
  });
  it('has nowhere to move things to on the last day, so it keeps them', () => { const r = lighten([task('a'), task('b')], LAST, () => 0); expect(r.move).toEqual([]); expect(r.keep).toHaveLength(2); expect(moveDate('2027-12-27', LAST)).toBe(LAST); });
  it('ends the content strip on 31 December', () => { const s = strip([], '2027-12-20'); expect(s.days).toHaveLength(12); expect(s.gap.to).toBe(LAST); });
  it('keeps the words when a note points past the year', () => { expect(extractSteps('- Call Sam tomorrow', LAST).every((x) => !x.due || inYear(x.due))).toBe(true); });
  it('shows the end date it will really use', () => { const p = entryInYear('trip 30 dec to 2 jan', { today: FIRST, min: 0 }); expect(p.endDate).toBe(LAST); expect(p.bits.join(' ')).not.toMatch(/2028|2 Jan/); });
  it('sets up on 31 December without spilling over', () => { const r = buildSetup({ ...blankAnswers(), areas: ['body', 'mind'], goals: { body: { title: 'Walk', steps: ['Buy shoes'], habit: '', hours: 1 }, mind: { title: 'Read', steps: ['Buy a book'], habit: '', hours: 1 } } }, LAST, String); for (const x of r.items) if (x.make.kind === 'task') expect(inYear(x.make.date)).toBe(true); });
  it('stops any screen from saving a date in another year', () => {
    const id = put('tasks', { title: 'x', date: '2028-01-03', pri: 2, order: 0 }); expect(getOne('tasks', id)!.date).toBe(LAST); patch('tasks', id, { date: '2026-12-30' }); expect(getOne('tasks', id)!.date).toBe(FIRST);
    const old = put('events', { title: 'Gym', date: '2026-11-02', cat: 'me', repeat: { freq: 'week', every: 1 } }); expect(getOne('events', old)!.date).toBe('2026-11-02');
  });
});
describe('found in review', () => {
  it('leaves a cleared date empty', () => { const id = put('deals', { name: 'x', stage: 'lead', nextDate: '' }); expect(getOne('deals', id)!.nextDate).toBe(''); });
  it('reads a deadline from the goal itself', () => { expect(dueOf('Give ten short talks in eight weeks', FIRST)).toBe('2027-02-26'); expect(dueOf('Run a half marathon', FIRST)).toBe(LAST); expect(dueOf('Learn chess in six months', '2027-09-01')).toBe(LAST); });
  it('does not book the weekly review over a goal session', () => { const r = buildSetup({ ...blankAnswers(), areas: ['body', 'mind', 'growth'], goals: { body: { title: 'Swim', steps: [], habit: '', hours: 3 }, mind: { title: 'Read', steps: [], habit: '', hours: 3 }, growth: { title: 'Paint', steps: [], habit: '', hours: 3 } }, hours: 9 }, FIRST, String); const sun = r.items.flatMap((x) => (x.make.kind === 'event' && x.make.ev.repeat?.days?.includes(0) ? [x.make.ev] : [])).sort((a, b) => a.start! - b.start!); expect(sun.length).toBeGreaterThan(1); for (let i = 1; i < sun.length; i++) expect(sun[i].start!).toBeGreaterThanOrEqual(sun[i - 1].end!); });
  it('keeps free time inside the window it was asked about', () => expect(gaps([{ from: 1380, to: 1410 }], 525, 1260)).toEqual([{ from: 525, to: 1260 }]));
  it('reads a lone separator before three digits as thousands', () => expect(['1.234', '12.500', '0.125', '1.23'].map(parseAmount)).toEqual([1234, 12500, 0.125, 1.23]));
});

import { describe, expect, it } from 'vitest';
import { columns, fitLanes, rowSegs } from '@/features/calendar/layout';
import { applyEdit, removeOcc, type Draft } from '@/features/calendar/series';
import { occurrences } from '@/lib/recur';
import type { Event } from '@/store/schema';

const ev: Event = { id: 'a', u: 0, title: 'Gym', cat: 'me', date: '2027-01-04', start: 420, end: 480, repeat: { freq: 'week', every: 1, days: [1] } };
const draft = (p: Partial<Draft>): Draft => { const { id: _i, u: _u, ...rest } = ev; return { ...rest, ...p }; };
const days = (docs: Omit<Event, 'u'>[]) => occurrences(docs.map((d) => ({ ...d, u: 0 })), '2027-01-01', '2027-01-31').map((o) => `${o.date} ${o.ev.title}`);

describe('series editing', () => {
  it('only this one', () => {
    expect(days(applyEdit(ev, '2027-01-11', draft({ date: '2027-01-12', title: 'Swim' }), 'one', 'b'))).toEqual(['2027-01-04 Gym', '2027-01-12 Swim', '2027-01-18 Gym', '2027-01-25 Gym']);
  });
  it('this and later', () => {
    expect(days(applyEdit(ev, '2027-01-18', draft({ date: '2027-01-19', title: 'Swim' }), 'later', 'b'))).toEqual(['2027-01-04 Gym', '2027-01-11 Gym', '2027-01-19 Swim', '2027-01-26 Swim']);
  });
  it('every one, shifting days and skipped dates together', () => {
    const skipped = { ...ev, repeat: { ...ev.repeat!, except: ['2027-01-11'] } };
    const out = applyEdit(skipped, '2027-01-18', draft({ date: '2027-01-19', repeat: skipped.repeat }), 'every', 'b');
    expect(days(out)).toEqual(['2027-01-05 Gym', '2027-01-19 Gym', '2027-01-26 Gym']);
    expect(out).toHaveLength(1);
  });
  it('deletes by scope', () => {
    expect(removeOcc(ev, '2027-01-11', 'every')).toEqual({ remove: 'a' });
    expect(removeOcc(ev, '2027-01-04', 'later')).toEqual({ remove: 'a' });
    expect(removeOcc(ev, '2027-01-11', 'one')).toMatchObject({ save: { repeat: { except: ['2027-01-11'] } } });
    expect(removeOcc(ev, '2027-01-18', 'later')).toMatchObject({ save: { repeat: { until: '2027-01-17' } } });
  });
});

describe('grid layout', () => {
  it('splits overlaps side by side', () => {
    expect(columns([{ start: 540, end: 600 }, { start: 570, end: 630 }, { start: 600, end: 660 }, { start: 700, end: 760 }])).toEqual([{ col: 0, cols: 2 }, { col: 1, cols: 2 }, { col: 0, cols: 2 }, { col: 0, cols: 1 }]);
  });
  it('gives tape the top lane and counts what does not fit', () => {
    const segs = rowSegs([{ date: '2027-01-05', end: '2027-01-05' }, { date: '2027-01-04', end: '2027-01-06' }, { date: '2027-01-05', end: '2027-01-05' }], '2027-01-04', 7);
    expect(segs.map((s) => [s.col, s.span, s.lane])).toEqual([[0, 3, 0], [1, 1, 1], [1, 1, 2]]);
    const { shown, more } = fitLanes(segs, 7, 2);
    expect(shown).toHaveLength(1);
    expect(more[1]).toBe(2);
  });
});

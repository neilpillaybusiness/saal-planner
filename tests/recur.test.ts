import { describe, expect, it } from 'vitest';
import { byDay, occurrences } from '@/lib/recur';
import type { Event, Repeat } from '@/store/schema';

const ev = (date: string, repeat?: Repeat, extra: Partial<Event> = {}): Event => ({ id: 'a', u: 0, title: 't', cat: 'me', date, repeat, ...extra });
const dates = (e: Event, from: string, to: string) => occurrences([e], from, to).map((o) => o.date);

describe('occurrences', () => {
  it('one-off inside and outside the window', () => {
    expect(dates(ev('2027-01-05'), '2027-01-01', '2027-01-31')).toEqual(['2027-01-05']);
    expect(dates(ev('2027-02-05'), '2027-01-01', '2027-01-31')).toEqual([]);
  });
  it('daily with an interval, starting long before the window', () => {
    expect(dates(ev('2020-01-01', { freq: 'day', every: 3 }), '2027-01-01', '2027-01-09')).toEqual(['2027-01-03', '2027-01-06', '2027-01-09']);
  });
  it('weekly on picked days, never before the first date', () => {
    expect(dates(ev('2027-01-06', { freq: 'week', every: 1, days: [1, 3, 5] }), '2027-01-01', '2027-01-12')).toEqual(['2027-01-06', '2027-01-08', '2027-01-11']);
  });
  it('Sunday sits at the end of its Monday week', () => {
    expect(dates(ev('2027-01-04', { freq: 'week', every: 2, days: [0, 1] }), '2027-01-01', '2027-01-31')).toEqual(['2027-01-04', '2027-01-10', '2027-01-18', '2027-01-24']);
  });
  it('every third week keeps its phase years later', () => {
    const got = dates(ev('2024-01-02', { freq: 'week', every: 3 }), '2027-01-01', '2027-02-15');
    const epoch = Date.UTC(2024, 0, 2);
    expect(got.length).toBeGreaterThan(0);
    for (const d of got) expect((Date.parse(d) - epoch) % (21 * 86400000)).toBe(0);
  });
  it('monthly on the 31st skips short months and never drifts', () => {
    expect(dates(ev('2027-01-31', { freq: 'month', every: 1 }), '2027-01-01', '2027-07-31')).toEqual(['2027-01-31', '2027-03-31', '2027-05-31', '2027-07-31']);
  });
  it('quarterly far from the start', () => {
    expect(dates(ev('2019-02-15', { freq: 'month', every: 3 }), '2027-01-01', '2027-12-31')).toEqual(['2027-02-15', '2027-05-15', '2027-08-15', '2027-11-15']);
  });
  it('29 February comes round only in leap years', () => {
    expect(dates(ev('2024-02-29', { freq: 'year', every: 1 }), '2025-01-01', '2032-12-31')).toEqual(['2028-02-29', '2032-02-29']);
  });
  it('yearly every two years', () => {
    expect(dates(ev('2001-03-14', { freq: 'year', every: 2 }), '2027-01-01', '2030-12-31')).toEqual(['2027-03-14', '2029-03-14']);
  });
  it('until is inclusive', () => {
    expect(dates(ev('2027-01-01', { freq: 'day', every: 1, until: '2027-01-03' }), '2027-01-01', '2027-01-31')).toHaveLength(3);
  });
  it('except skips single dates', () => {
    expect(dates(ev('2027-01-01', { freq: 'day', every: 1, until: '2027-01-03', except: ['2027-01-02'] }), '2027-01-01', '2027-01-31')).toEqual(['2027-01-01', '2027-01-03']);
  });
  it('multi-day events that started before the window still show', () => {
    const e = ev('2026-12-30', undefined, { endDate: '2027-01-02' });
    expect(occurrences([e], '2027-01-01', '2027-01-07')).toMatchObject([{ date: '2026-12-30', end: '2027-01-02' }]);
    expect([...byDay(occurrences([e], '2027-01-01', '2027-01-07'), '2027-01-01', '2027-01-07').keys()]).toEqual(['2027-01-01', '2027-01-02']);
  });
  it('repeating multi-day events overlap the window edge', () => {
    const e = ev('2027-01-01', { freq: 'week', every: 1 }, { endDate: '2027-01-04' });
    expect(dates(e, '2027-01-11', '2027-01-12')).toEqual(['2027-01-08']);
    const m = ev('2026-01-30', { freq: 'month', every: 1 }, { endDate: '2026-02-03' });
    expect(dates(m, '2027-02-01', '2027-02-02')).toEqual(['2027-01-30']);
    const d = ev('2027-01-01', { freq: 'day', every: 5 }, { endDate: '2027-01-02' });
    expect(dates(d, '2027-01-07', '2027-01-07')).toEqual(['2027-01-06']);
  });
  it('sorts all-day before timed on the same day', () => {
    const got = occurrences([ev('2027-01-01', undefined, { id: 'late', start: 900 }), ev('2027-01-01', undefined, { id: 'allday' })], '2027-01-01', '2027-01-01');
    expect(got.map((o) => o.ev.id)).toEqual(['allday', 'late']);
  });
});

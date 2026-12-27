import { describe, expect, it } from 'vitest';
import { parseICS, toICS } from '@/lib/ics';
import { occurrences } from '@/lib/recur';
import type { Event } from '@/store/schema';

process.env.TZ = 'Asia/Kolkata';
const wrap = (...body: string[]) => ['BEGIN:VCALENDAR', 'VERSION:2.0', ...body, 'END:VCALENDAR'].join('\r\n');
const vevent = (...l: string[]) => ['BEGIN:VEVENT', ...l, 'END:VEVENT'].join('\r\n');
const one = (...l: string[]) => parseICS(wrap(vevent('UID:x', ...l)), 'me');
const dates = (e: Omit<Event, 'u'>, from: string, to: string) => occurrences([{ ...e, u: 0 }], from, to).map((o) => o.date);

describe('parseICS', () => {
  it('reads floating times, folded lines and escapes', () => {
    const [e] = one('SUMMARY:Dinner\\, then a very long', '  walk', 'LOCATION:A\\;B', 'DESCRIPTION:line1\\nline2', 'DTSTART:20270105T190000', 'DTEND:20270105T203000');
    expect(e).toMatchObject({ id: 'ics-x', title: 'Dinner, then a very long walk', place: 'A;B', note: 'line1\nline2', date: '2027-01-05', start: 1140, end: 1230, cat: 'me' });
  });
  it('treats all-day DTEND as exclusive', () => {
    expect(one('DTSTART;VALUE=DATE:20270212', 'DTEND;VALUE=DATE:20270219')[0]).toMatchObject({ date: '2027-02-12', endDate: '2027-02-18' });
    const [single] = one('DTSTART;VALUE=DATE:20270212', 'DTEND;VALUE=DATE:20270213');
    expect(single.endDate).toBeUndefined();
    expect(single.start).toBeUndefined();
  });
  it('converts UTC and TZID into local time', () => {
    expect(one('DTSTART:20270105T200000Z')[0]).toMatchObject({ date: '2027-01-06', start: 90 });
    expect(one('DTSTART;TZID=America/New_York:20270105T090000', 'DTEND;TZID=America/New_York:20270105T100000')[0]).toMatchObject({ date: '2027-01-05', start: 1170, end: 1230 });
    expect(one('DTSTART;TZID="Europe/London":20270705T090000')[0]).toMatchObject({ start: 810 });
    expect(one('DTSTART;TZID=India Standard Time:20270105T090000')[0]).toMatchObject({ start: 540 });
  });
  it('reads DURATION', () => {
    expect(one('DTSTART:20270105T090000', 'DURATION:PT1H30M')[0]).toMatchObject({ start: 540, end: 630 });
    expect(one('DTSTART;VALUE=DATE:20270105', 'DURATION:P3D')[0]).toMatchObject({ endDate: '2027-01-07' });
  });
  it('handles ends at and past midnight', () => {
    expect(one('DTSTART:20270105T230000', 'DTEND:20270106T000000')[0]).toMatchObject({ start: 1380, end: 1440 });
    expect(one('DTSTART:20270105T230000', 'DTEND:20270106T010000')[0]).toMatchObject({ endDate: '2027-01-06', start: 1380, end: 60 });
  });
  it('reads RRULE, turning COUNT into until', () => {
    const [e] = one('DTSTART:20270104T090000', 'RRULE:FREQ=WEEKLY;BYDAY=MO,WE;COUNT=4');
    expect(e.repeat).toEqual({ freq: 'week', every: 1, days: [1, 3], until: '2027-01-13' });
    expect(one('DTSTART:20270131T090000', 'RRULE:FREQ=MONTHLY;COUNT=3')[0].repeat?.until).toBe('2027-05-31');
    expect(one('DTSTART:20270101T090000', 'RRULE:FREQ=DAILY;INTERVAL=2;UNTIL=20270110T235959')[0].repeat).toEqual({ freq: 'day', every: 2, until: '2027-01-10' });
    expect(one('DTSTART:20270104T090000', 'RRULE:FREQ=DAILY;BYDAY=MO,TU')[0].repeat).toMatchObject({ freq: 'week', days: [1, 2] });
  });
  it('moves weekly day picks when the zone moves the date', () => {
    const [e] = one('DTSTART:20270104T200000Z', 'RRULE:FREQ=WEEKLY;BYDAY=MO');
    expect(e).toMatchObject({ date: '2027-01-05', repeat: { days: [2] } });
  });
  it('writes out "second Monday" rules as dated events', () => {
    const got = one('SUMMARY:Board', 'DTSTART;VALUE=DATE:20270111', 'RRULE:FREQ=MONTHLY;BYDAY=2MO;COUNT=3');
    expect(got.map((e) => e.date)).toEqual(['2027-01-11', '2027-02-08', '2027-03-08']);
    expect(new Set(got.map((e) => e.id)).size).toBe(3);
  });
  it('applies EXDATE and RECURRENCE-ID overrides', () => {
    const got = parseICS(wrap(
      vevent('UID:s', 'SUMMARY:Sync', 'DTSTART:20270104T100000', 'RRULE:FREQ=WEEKLY;COUNT=5', 'EXDATE:20270111T100000'),
      vevent('UID:s', 'SUMMARY:Sync moved', 'RECURRENCE-ID:20270118T100000', 'DTSTART:20270119T110000'),
      vevent('UID:s', 'RECURRENCE-ID:20270125T100000', 'DTSTART:20270125T100000', 'STATUS:CANCELLED'),
    ), 'work');
    expect(got).toHaveLength(2);
    expect(dates(got[0], '2027-01-01', '2027-03-01')).toEqual(['2027-01-04', '2027-02-01']);
    expect(got[1]).toMatchObject({ id: 'ics-s-20270118', title: 'Sync moved', date: '2027-01-19', start: 660 });
  });
  it('tolerates junk, alarms and missing pieces', () => {
    expect(parseICS('not a calendar', 'me')).toEqual([]);
    expect(parseICS('', 'me')).toEqual([]);
    expect(one('DTSTART:garbage')).toEqual([]);
    expect(one('SUMMARY:no start')).toEqual([]);
    expect(one('DTSTART:20271345T090000')).toEqual([]);
    const [e] = one('???', 'DTSTART:20270105T090000', 'BEGIN:VALARM', 'DESCRIPTION:alarm text', 'END:VALARM', 'SUMMARY:Real');
    expect(e).toMatchObject({ title: 'Real' });
    expect(e.note).toBeUndefined();
  });
  it('marks feed events and gives a stable id without a UID', () => {
    const text = wrap(vevent('SUMMARY:A', 'DTSTART:20270105T090000'));
    expect(parseICS(text, 'me', 'f1')[0].feed).toBe('f1');
    expect(parseICS(text, 'me')[0].id).toBe(parseICS(text, 'me')[0].id);
  });
});

describe('toICS', () => {
  const events: Event[] = [
    { id: 'abc', u: 1, cat: 'me', title: 'Comma, semi; back\\slash', date: '2027-01-05', start: 660, end: 720, note: 'two\nlines', place: 'Pune' },
    { id: 'trip', u: 1, cat: 'me', title: 'Trip', date: '2027-02-12', endDate: '2027-02-18' },
    { id: 'rep', u: 1, cat: 'me', title: 'Gym', date: '2027-01-04', start: 420, end: 480, repeat: { freq: 'week', every: 2, days: [1, 5], until: '2027-03-01', except: ['2027-01-08'] } },
    { id: 'bday', u: 1, cat: 'me', title: 'Birthday', date: '2027-03-14', repeat: { freq: 'year', every: 1 } },
    { id: 'night', u: 1, cat: 'me', title: 'Night shift', date: '2027-01-05', endDate: '2027-01-06', start: 1380, end: 60 },
  ];
  const out = toICS(events, 'Saal');
  it('writes CRLF lines no longer than 75 bytes', () => {
    const long = toICS([{ id: 'l', u: 1, cat: 'me', title: 'नमस्ते '.repeat(30), date: '2027-01-01' }], 'x');
    for (const line of long.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(out.replace(/\r\n/g, '')).not.toContain('\n');
    expect(parseICS(long, 'me')[0].title).toBe('नमस्ते '.repeat(30).trim());
  });
  it('uses floating local times and exclusive all-day ends', () => {
    expect(out).toContain('DTSTART:20270105T110000\r\n');
    expect(out).toContain('DTEND;VALUE=DATE:20270219');
    expect(out).toContain('UNTIL=20270301T235959');
  });
  it('round trips', () => {
    const back = parseICS(out, 'me');
    expect(back).toEqual(events.map(({ u: _u, ...e }) => e));
  });
});

describe('hostile files', () => {
  const file = (uid: string, rule = '') => `BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nUID:${uid}\r\nDTSTART:20270104T090000\r\nSUMMARY:x\r\n${rule}END:VEVENT\r\nEND:VCALENDAR`;
  it('keeps ids short and never empty', () => { const a = parseICS(file('A'.repeat(400)), 'me')[0].id; expect(a.length).toBeLessThan(120); expect(parseICS(file('A'.repeat(399) + 'B'), 'me')[0].id).not.toBe(a); expect(parseICS(file('@saal'), 'me')[0].id.length).toBeGreaterThan(4); });
  it('survives a silly interval', () => expect(parseICS(file('q', 'RRULE:FREQ=YEARLY;INTERVAL=999999999;COUNT=9\r\n'), 'me')).toHaveLength(1));
});

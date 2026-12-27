import { describe, expect, it } from 'vitest';
import { parseEntry, type Parsed } from '@/lib/parse';

// Sunday 27 December 2026, 10:00
const now = { today: '2026-12-27', min: 600 };
const p = (s: string) => parseEntry(s, now);
const weekdays = [1, 2, 3, 4, 5];

const cases: [string, Partial<Parsed>][] = [
  ['dentist tue 11am', { kind: 'event', title: 'dentist', date: '2026-12-29', start: 660 }],
  ['Dentist Tuesday at 11 am', { title: 'Dentist', date: '2026-12-29', start: 660 }],
  ['walk every day 8am', { title: 'walk', date: '2026-12-28', start: 480, repeat: { freq: 'day', every: 1 } }],
  ['walk daily 8pm', { title: 'walk', date: '2026-12-27', start: 1200, repeat: { freq: 'day', every: 1 } }],
  ['gym mon wed fri 7-8am', { title: 'gym', date: '2026-12-28', start: 420, end: 480, repeat: { freq: 'week', every: 1, days: [1, 3, 5] } }],
  ['swim tue, thu and sat 6pm', { title: 'swim', repeat: { freq: 'week', every: 1, days: [2, 4, 6] }, start: 1080 }],
  ['call mum tomorrow at 6:30pm for 20 min', { kind: 'event', title: 'call mum', date: '2026-12-28', start: 1110, end: 1130, mins: 20 }],
  ['goa trip 12-18 feb', { kind: 'event', title: 'goa trip', date: '2027-02-12', endDate: '2027-02-18' }],
  ['goa trip 12 feb to 18 feb', { title: 'goa trip', date: '2027-02-12', endDate: '2027-02-18' }],
  ['goa trip feb 12-18', { title: 'goa trip', date: '2027-02-12', endDate: '2027-02-18' }],
  ['year end break 30 dec - 3 jan', { title: 'year end break', date: '2026-12-30', endDate: '2027-01-03' }],
  ['rent every month on 1st', { kind: 'event', title: 'rent', date: '2027-01-01', repeat: { freq: 'month', every: 1 } }],
  ['pay rent monthly on the 5th', { title: 'pay rent', date: '2027-01-05', repeat: { freq: 'month', every: 1 } }],
  ['yoga weekdays 6am', { title: 'yoga', date: '2026-12-28', start: 360, repeat: { freq: 'week', every: 1, days: weekdays } }],
  ['standup every weekday 10am', { title: 'standup', repeat: { freq: 'week', every: 1, days: weekdays } }],
  ["mum's birthday 14 march every year", { kind: 'event', title: "mum's birthday", date: '2027-03-14', repeat: { freq: 'year', every: 1 } }],
  ['submit GST by friday', { kind: 'task', title: 'submit GST', date: '2027-01-01' }],
  ['buy milk', { kind: 'task', title: 'buy milk', date: undefined, dated: false }],
  ['buy milk tomorrow', { kind: 'task', title: 'buy milk', date: '2026-12-28' }],
  ['lunch noon', { kind: 'event', title: 'lunch', date: '2026-12-27', start: 720 }],
  ['passport in 3 days', { title: 'passport', date: '2026-12-30' }],
  ['review next monday', { title: 'review', date: '2026-12-28' }],
  ['offsite next week', { title: 'offsite', date: '2026-12-28' }],
  ['brunch next sunday 11am', { title: 'brunch', date: '2027-01-03', start: 660 }],
  ['flight 18:30', { title: 'flight', date: '2026-12-27', start: 1110 }],
  ['flight 18h', { title: 'flight', start: 1080 }],
  ['drinks 5pm-6.30pm', { title: 'drinks', start: 1020, end: 1110 }],
  ['review 3-4pm', { title: 'review', start: 900, end: 960 }],
  ['deep work 11-1pm', { title: 'deep work', start: 660, end: 780 }],
  ['shift 11pm-1am', { title: 'shift', start: 1380, end: 60, date: '2026-12-27', endDate: '2026-12-28' }],
  ['dinner 12/2 8pm', { title: 'dinner', date: '2027-02-12', start: 1200 }],
  ['visa 3/11/2027', { title: 'visa', date: '2027-11-03' }],
  ['pitch Feb 12', { title: 'pitch', date: '2027-02-12' }],
  ['wedding 12 Feb 2028', { title: 'wedding', date: '2028-02-12' }],
  ['wedding March 3rd, 2027', { title: 'wedding', date: '2027-03-03' }],
  ['physio every tuesday until 30 june', { title: 'physio', date: '2026-12-29', repeat: { freq: 'week', every: 1, days: [2], until: '2027-06-30' } }],
  ['payday every 2 weeks', { title: 'payday', date: '2026-12-27', repeat: { freq: 'week', every: 2 } }],
  ['water plants every other day', { title: 'water plants', repeat: { freq: 'day', every: 2 } }],
  ['run sundays 7am', { title: 'run', date: '2027-01-03', repeat: { freq: 'week', every: 1, days: [0] } }],
  ['gym mon-fri 7am', { title: 'gym', repeat: { freq: 'week', every: 1, days: weekdays } }],
  ['conference mon to wed', { title: 'conference', date: '2026-12-28', endDate: '2026-12-30' }],
  ['retreat 5 jan for 3 days', { title: 'retreat', date: '2027-01-05', endDate: '2027-01-07' }],
  ['read for 45 minutes', { kind: 'task', title: 'read', mins: 45 }],
  ['call bank !!!', { kind: 'task', title: 'call bank', pri: 1 }],
  ['call bank !!', { title: 'call bank', pri: 2 }],
  ['sort photos !', { title: 'sort photos', pri: 3 }],
  ['urgent call bank', { title: 'call bank', pri: 1 }],
  ['deck review fri 3pm #work', { title: 'deck review', catHint: 'work', date: '2027-01-01', start: 900 }],
  ['dinner tonight at 8', { title: 'dinner', date: '2026-12-27', start: 1200 }],
  ['sun 5pm football', { title: 'football', date: '2026-12-27', start: 1020 }],
  ['daily standup 11am', { title: 'daily standup', repeat: { freq: 'day', every: 1 }, start: 660 }],
  ['weekly review fri 5pm', { title: 'weekly review', repeat: { freq: 'week', every: 1 }, date: '2027-01-01' }],
  ['urgent care visit', { title: 'urgent care visit', pri: undefined }],
];

describe('parseEntry', () => {
  it.each(cases)('%s', (input, want) => { expect(p(input)).toMatchObject(want); });

  it.each([
    'may I join the club', 'buy sunscreen', 'march for climate', 'second draft', '1 on 1 with Asha', 'read 24 books',
    'sit in the sun', 'SAT prep', '2h revision', 'open 24/7 helpline', 'train for 1/2 marathon', 'top 10 ideas', 'iphone 15 case', 'write chapter 3-4',
  ])('leaves title words alone: %s', (input) => {
    const r = p(input);
    expect(r).toMatchObject({ kind: 'task', title: input, dated: false });
    expect(r.start).toBeUndefined();
    expect(r.date).toBeUndefined();
  });

  it('a weekday named today means today until the time has passed', () => {
    const tue = { today: '2026-12-29', min: 600 };
    expect(parseEntry('dentist tue 11am', tue).date).toBe('2026-12-29');
    expect(parseEntry('dentist tue 9am', tue).date).toBe('2027-01-05');
    expect(parseEntry('dentist tue', tue).date).toBe('2026-12-29');
  });
  it('rolls past times and dates forward', () => {
    expect(p('tea 9am').date).toBe('2026-12-28');
    expect(p('party 2 jan').date).toBe('2027-01-02');
    expect(p('party 26 dec').date).toBe('2027-12-26');
  });
  it('says what it understood', () => {
    expect(p('dentist tue 11am-12pm').bits).toEqual(['Tue 29 Dec', '11am to 12pm']);
    expect(p('yoga weekdays 6am').bits).toEqual(['every weekday', 'from Mon 28 Dec 2026'.replace(' 2026', ''), '6am']);
    expect(p('goa 12-18 feb').bits).toEqual(['Fri 12 Feb 2027 to Thu 18 Feb 2027']);
    expect(p('rent every month on 1st').bits[0]).toBe('every month on the 1st');
  });
  it('copes with empty and date-only input', () => {
    expect(p('')).toMatchObject({ title: '', kind: 'task', bits: [] });
    expect(p('tomorrow 5pm')).toMatchObject({ title: '', date: '2026-12-28', start: 1020 });
  });
});

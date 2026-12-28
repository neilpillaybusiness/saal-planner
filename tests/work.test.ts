import { describe, expect, it } from 'vitest';
import type { Content, Deal } from '@/store/schema';
import ideas from '../src/data/ideas.json';
import { balance, blanks, breakEven, chase, chars, fill, hourly, limitFor, pickIdeas, priceChange, strip, suggested, summary, rowFor, weeks, weighted, type Idea } from '../src/features/work/work.logic';

const post = (p: Partial<Content>): Content => ({ id: Math.random().toString(), u: 1, title: 't', channel: '', stage: 'posted', ...p });
const deal = (p: Partial<Deal>): Deal => ({ id: Math.random().toString(), u: 1, name: 'Asha', stage: 'lead', ...p });

describe('content', () => {
  it('finds the longest gap in the next four weeks', () => {
    const s = strip([post({ date: '2026-12-29' }), post({ date: '2027-01-10' })], '2026-12-27');
    expect(s.days).toHaveLength(28);
    expect(s.gap).toEqual({ days: 13, from: '2027-01-11', to: '2027-01-23' });
    expect(s.planned).toBe(2);
  });
  it('counts the last ten posted and nudges toward 5, 3, 2', () => {
    const items = [...Array(6).fill('reach'), ...Array(3).fill('trust'), 'sell'].map((goal, i) => post({ goal, date: `2026-12-${10 + i}` }));
    items.push(post({ goal: 'sell', date: '2026-01-01' }), post({ goal: 'sell', stage: 'draft' }));
    const b = balance(items);
    expect(b.line).toBe('Last 10 posts: 6 reach, 3 trust, 1 sell.');
    expect(b.nudge).toContain('ask for the order');
    expect(balance([]).nudge).toBe('');
  });
  it('gives five ideas, then five others, and fills blanks', () => {
    const a = pickIdeas(ideas as Idea[], 'reach', '', 0); const b = pickIdeas(ideas as Idea[], 'reach', '', 1);
    expect([a.length, b.length]).toEqual([5, 5]);
    expect(a.some((x) => b.includes(x))).toBe(false);
    expect(pickIdeas(ideas as Idea[], 'sell', 'story', 3)).toHaveLength(4);
    expect(blanks('Show [a thing] now')).toEqual(['Show ', 'a thing', ' now']);
    expect(fill('[x] and [y]', { 1: 'tea ' })).toBe('tea and [y]');
  });
  it('knows channel limits and counts emoji as one', () => {
    expect([limitFor('x'), limitFor('LinkedIn'), limitFor('Podcast')]).toEqual([280, 3000, undefined]);
    expect(chars('a\u{1F600}')).toBe(2);
  });
});

describe('clients', () => {
  it('puts the most overdue first and leaves closed deals out', () => {
    const c = chase([deal({ name: 'b', nextDate: '2026-12-27' }), deal({ name: 'a', nextDate: '2026-12-20' }), deal({ name: 'c' }), deal({ name: 'd', nextDate: '2027-01-02' }), deal({ name: 'w', stage: 'won', nextDate: '2026-12-01' })], '2026-12-27');
    expect([c.now.map((d) => d.name), c.undated.map((d) => d.name), c.later.map((d) => d.name)]).toEqual([['a', 'b'], ['c'], ['d']]);
  });
  it('weights 10, 25 and 50 percent', () => {
    expect(weighted([deal({ value: 1000 }), deal({ stage: 'talking', value: 1000 }), deal({ stage: 'proposal', value: 1000 }), deal({ stage: 'won', value: 9999 })]).total).toBe(850);
    expect(weighted([]).total).toBe(0);
  });
  it('switches template after a week of quiet', () => expect([suggested('proposal', 2).id, suggested('proposal', 7).id]).toEqual(['proposal', 'proposal-quiet']));
});

describe('numbers', () => {
  it('lists twelve Mondays ending this week', () => {
    const w = weeks('2027-06-27');
    expect(weeks('2027-06-27', 0).at(-1)).toBe('2027-06-27');
    expect(weeks('2027-01-01')).toEqual(['2026-12-28']);
    expect(rowFor([{ id: 'a', u: 1, week: '2027-06-21' }], '2027-06-20', 0)?.id).toBe('a');
    expect(rowFor([{ id: 'a', u: 1, week: '2027-06-20' }], '2027-06-21', 1)?.id).toBe('a');
    expect([w.length, w[0], w[11]]).toEqual([12, '2027-04-05', '2027-06-21']);
  });
  it('sums profit and conversion, with no divide by zero', () => {
    expect(summary([{ id: 'a', u: 1, week: 'a', revenue: 100, costs: 140, leads: 10, calls: 4 }, undefined], 1)).toMatchObject({ profit: -40, leadToCall: 40, callToWon: 25 });
    expect(summary([], 0)).toMatchObject({ leadToCall: null, callToWon: null });
  });
  it('works out an hourly rate', () => {
    expect(hourly(900000, 100000, 10, 25, 44)).toMatchObject({ tax: 100000, hours: 1100, rate: 1000 });
    expect([hourly(1, 1, 10, 0, 40), hourly(1, 1, 100, 10, 10)]).toEqual([null, null]);
  });
  it('finds break-even, or says none', () => {
    expect(breakEven(1000, 30, 17)).toEqual({ margin: 13, units: 77 });
    expect(breakEven(1000, 10, 10)).toBeNull();
    expect(breakEven(0, 10, 5)?.units).toBe(0);
  });
  it('shows what a price rise does', () => {
    const r = priceChange(100, 60, 200, 10, -10);
    expect([Math.round(r.before), Math.round(r.after), Math.round(r.evenPct!)]).toEqual([8000, 9000, -20]);
    expect(priceChange(100, 60, 200, -50, 0).evenPct).toBeNull();
  });
});

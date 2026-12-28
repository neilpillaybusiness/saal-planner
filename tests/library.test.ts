import { describe, expect, it } from 'vitest';
import books from '../src/data/books.json';
import shows from '../src/data/podcasts.json';
import { finishDate, finishOn, lowAreas, pickBooks, pickShows, safeUrl, usualPages, type Ask, type ShelfBook, type Show } from '../src/features/library/picks';

const all = books as ShelfBook[];
const ask: Ask = { help: 'habits', mins: 20, level: 'easy', kind: 'either' };

describe('pace', () => {
  it('counts today as the first day', () => {
    expect(finishDate(100, 10, 18, '2027-01-01')).toBe('2027-01-05');
    expect(finishDate(100, 100, 18, '2027-01-01')).toBeNull();
    expect(finishDate(100, 0, 0, '2027-01-01')).toBeNull();
    expect(finishOn('2027-03-03')).toBe('on Wed 3 Mar');
    expect(finishOn('2028-02-02')).toBe('after this year ends');
    expect(usualPages([{ pages: 10 }, {}, { pages: 20 }])).toBe(15);
  });
});

describe('book picks', () => {
  it('gives 3 on topic with a reason and a finish date', () => {
    const p = pickBooks(all, ask, [], [], [], '2027-01-01');
    expect(p).toHaveLength(3);
    for (const x of p) { expect(x.book.topic).toBe('habits'); expect(x.reason).toContain('habits'); expect(x.sum).toMatch(/you finish on \w{3} \d+ \w{3}/); }
  });
  it('leaves out owned and skipped books', () => {
    const first = pickBooks(all, ask, [], [], [], '2027-01-01');
    const next = pickBooks(all, ask, [], [first[0].book.t], [first[1].book.t], '2027-01-01').map((x) => x.book.t);
    expect(next).not.toContain(first[0].book.t); expect(next).not.toContain(first[1].book.t);
  });
  it('honours fiction or not', () => {
    expect(pickBooks(all, { ...ask, help: 'story', kind: 'fiction' }, [], [], [], '2027-01-01').every((x) => x.book.topic === 'fiction')).toBe(true);
    expect(pickBooks(all, { ...ask, help: 'story', kind: 'nonfiction' }, [], [], [], '2027-01-01').some((x) => x.book.topic === 'fiction')).toBe(false);
  });
  it('uses low life wheel areas', () => {
    expect(lowAreas({ body: 3, mind: 8, money: 4, fun: 9 })).toEqual(['body', 'money']);
    expect(lowAreas({ body: 5, mind: 5 })).toEqual([]);
  });
});

describe('podcasts', () => {
  it('prefers shows that fit the time', () => {
    const p = pickShows(shows as Show[], '', 30);
    expect(p[0].mins).toBeLessThanOrEqual(30);
  });
  it('only allows http links', () => {
    expect(safeUrl('https://example.com/a')).toBe('https://example.com/a');
    expect(safeUrl('javascript:alert(1)')).toBeNull();
    expect(safeUrl('not a url')).toBeNull();
  });
});

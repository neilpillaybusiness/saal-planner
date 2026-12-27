import { describe, expect, it } from 'vitest';
import { cell, dedupe, guessMapping, parseAmount, parseCSV, parseDate, toCSV, toRows, type Row } from '../src/features/money/csv.logic';

describe('csv', () => {
  it('reads quotes, doubled quotes, CRLF and a BOM', () => {
    expect(parseCSV('﻿a,b\r\n"x, y","say ""hi"""\r\n\r\n')).toEqual([['a', 'b'], ['x, y', 'say "hi"']]);
    expect(parseCSV('a;b\n1;2')).toEqual([['a', 'b'], ['1', '2']]);
  });
  it('reads common date and amount shapes, and refuses impossible ones', () => {
    expect([parseDate('05/12/2026', true), parseDate('05/12/2026', false), parseDate('5-Dec-26', true), parseDate('31/02/2026', true)]).toEqual(['2026-12-05', '2026-05-12', '2026-12-05', null]);
    expect([parseAmount('₹1,200.50'), parseAmount('(300)'), parseAmount('450 Dr'), parseAmount('Rs. 90'), parseAmount('abc'), parseAmount('-75')]).toEqual([1200.5, -300, -450, 90, null, -75]);
    expect(['1.200,50', '450,00', '1,65,000', '1.234.567', '12,34,567.89', '1,234', '0.5', '€ 9,9'].map(parseAmount)).toEqual([1200.5, 450, 165000, 1234567, 1234567.89, 1234, 0.5, 9.9]);
  });
  it('maps a bank statement with debit and credit columns', () => {
    const [head, ...body] = parseCSV('Date,Narration,Debit,Credit\n01/12/2026,Rent,25000,\n02/12/2026,Salary,,90000\nbad,row,1,');
    const out = toRows(body, guessMapping(head));
    expect(out.skipped).toBe(1);
    expect(out.rows.map((r) => [r.dir, r.amount, r.note])).toEqual([['out', 25000, 'Rent'], ['in', 90000, 'Salary']]);
  });
  it('dedupes by count', () => {
    const a: Row = { date: '2026-12-01', amount: 50, dir: 'out', cat: 'Food', note: 'Chai' };
    expect(dedupe([a, a], [a])).toEqual({ fresh: [a], dupes: 1 });
  });
  it('guards formula cells and round-trips them', () => {
    expect(cell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
    expect([cell('+1'), cell('-1'), cell('@a'), cell('plain')]).toEqual(["'+1", "'-1", "'@a", 'plain']);
    const rows: Row[] = [{ date: '2026-12-01', amount: 5, dir: 'out', cat: 'Food', note: '=1+1' }];
    const [head, ...body] = parseCSV(toCSV(rows));
    expect(toRows(body, guessMapping(head)).rows).toEqual(rows);
  });
});

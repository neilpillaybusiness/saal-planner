import { describe, expect, it } from 'vitest';
import { cycleLength, nextRange, phaseOn } from '../src/features/body/cycle';
import type { Cycle } from '../src/store/schema';

const s = { cycle: { on: true, length: 28, period: 5 } };
const c = (start: string, end?: string): Cycle => ({ id: start, u: 1, start, ...(end && { end }) });

describe('cycle', () => {
  it('knows nothing before the first logged start', () => {
    expect(phaseOn('2027-01-01', [], s)).toBeNull();
    expect(phaseOn('2027-01-01', [c('2027-02-01')], s)).toBeNull();
  });
  it('walks through the phases of a 28 day cycle', () => {
    const at = (d: string) => phaseOn(d, [c('2027-01-01')], s, '2027-01-20')!.phase;
    expect(at('2027-01-01')).toBe('period');
    expect(at('2027-01-08')).toBe('follicular');
    expect(at('2027-01-14')).toBe('ovulation');
    expect(at('2027-01-20')).toBe('luteal');
  });
  it('says due when today is past the expected length, and projects future dates', () => {
    expect(phaseOn('2027-01-30', [c('2027-01-01')], s, '2027-01-30')).toMatchObject({ phase: 'due', predicted: false });
    expect(phaseOn('2027-01-29', [c('2027-01-01')], s, '2027-01-10')).toMatchObject({ phase: 'period', day: 1, predicted: true });
  });
  it('uses the logged end of a period', () => {
    expect(phaseOn('2027-01-07', [c('2027-01-01', '2027-01-07')], s, '2027-01-07')!.phase).toBe('period');
  });
  it('averages logged cycles and falls back to the setting', () => {
    expect(cycleLength([c('2027-01-01')], s)).toEqual({ length: 28, from: 0 });
    expect(cycleLength([c('2027-01-01'), c('2027-01-31'), c('2027-03-04')], s)).toEqual({ length: 31, from: 2 });
  });
  it('ignores implausible gaps and gives the next date as a range', () => {
    expect(cycleLength([c('2027-01-01'), c('2027-04-30')], s).from).toBe(0);
    expect(nextRange([c('2027-01-01')], s)).toEqual({ from: '2027-01-26', mid: '2027-01-29', to: '2027-02-01' });
    expect(nextRange([], s)).toBeNull();
  });
});

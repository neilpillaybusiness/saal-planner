import { describe, expect, it } from 'vitest';
import { avgSleep, debt, meanTime, onAxis, shiftNight, slept, span, timeSpread } from '../src/features/body/sleep';

const h = (hh: number, mm = 0) => hh * 60 + mm;

describe('sleep', () => {
  it('counts across midnight', () => {
    expect(slept(h(23, 30), h(7))).toBe(450);
    expect(slept(h(1), h(7))).toBe(360);
  });
  it('places a night on the 6pm to noon strip', () => {
    expect(span(h(23), h(7))).toEqual([300, 780]);
    expect(onAxis(h(13))).toBe(1080);
    expect(onAxis(h(17))).toBe(0);
  });
  it('moves a whole night without changing its length or leaving the strip', () => {
    expect(shiftNight(h(23), h(7), 60)).toEqual({ bed: 0, wake: h(8) });
    const late = shiftNight(h(23), h(7), 2000);
    expect(slept(late.bed, late.wake)).toBe(480);
    expect(late.wake).toBe(h(12));
  });
  it('averages duration', () => {
    expect(avgSleep([{ bed: h(23), wake: h(7) }, { bed: h(0), wake: h(6) }])).toBe(420);
    expect(avgSleep([])).toBe(0);
  });
  it('treats bedtimes either side of midnight as close together', () => {
    expect(meanTime([h(23, 50), h(0, 10)])).toBe(0);
    expect(timeSpread([h(23, 50), h(0, 10)])).toBe(10);
    expect(timeSpread([h(23)])).toBe(0);
  });
  it('adds up shortfall over logged nights only', () => {
    expect(debt([{ bed: h(0), wake: h(7) }, undefined, { bed: h(22), wake: h(7) }], 8)).toEqual({ mins: 0, logged: 2 });
    expect(debt([{ bed: h(1), wake: h(7) }, undefined], 8)).toEqual({ mins: 120, logged: 1 });
  });
});

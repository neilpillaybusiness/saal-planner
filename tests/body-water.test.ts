import { describe, expect, it } from 'vitest';
import { glasses, glassML, volumeOf } from '../src/features/body/units';
import { verdict } from '../src/features/body/sleep';

describe('water glasses', () => {
  it('counts whole glasses, metric and imperial', () => {
    expect(glasses(1300, 'metric')).toBe(5);
    expect(glasses(0, 'metric')).toBe(0);
    expect(glasses(Math.round(glassML('imperial')), 'imperial')).toBe(1);
    expect(glasses(Math.round(glassML('imperial')) * 8, 'imperial')).toBe(8);
  });
  it('writes amount of target', () => {
    expect(volumeOf(1300, 2000, 'metric')).toBe('1.3 of 2.0 L');
    expect(volumeOf(250, 2400, 'metric')).toBe('0.25 of 2.4 L');
    expect(volumeOf(1183, 1893, 'imperial')).toBe('40 of 64 fl oz');
  });
});

describe('sleep verdict', () => {
  it('gives one word against the target', () => {
    expect(verdict(480, 8)).toBe('On target');
    expect(verdict(540, 8)).toBe('On target');
    expect(verdict(450, 8)).toBe('Almost');
    expect(verdict(360, 8)).toBe('Short');
  });
});

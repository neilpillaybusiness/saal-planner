import { describe, expect, it } from 'vitest';
import { ring, satellites } from '../src/features/maps/bubbles.logic';

const gap = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe('bubble view geometry', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 12])('keeps %i bubbles apart, clear of the centre and on the stage', (n) => {
    for (const [sx, sy] of [[1, 1], [1.3, 1], [1, 1.3]]) {
      const g = ring(n, sx, sy);
      expect(g.bubbles).toHaveLength(n);
      g.bubbles.forEach((b, i) => {
        expect(gap(b, g.centre)).toBeGreaterThan(g.core + g.r);
        g.bubbles.slice(i + 1).forEach((c) => expect(gap(b, c)).toBeGreaterThan(2 * g.r));
        for (const p of satellites(b, g.r, 20)) {
          expect(p.x).toBeGreaterThanOrEqual(0); expect(p.x).toBeLessThanOrEqual(g.w);
          expect(p.y).toBeGreaterThanOrEqual(0); expect(p.y).toBeLessThanOrEqual(g.h);
        }
      });
    }
  });
  it('draws one satellite per branch, up to seven', () => {
    const [b] = ring(3).bubbles;
    expect(satellites(b, 14, 0)).toHaveLength(0);
    expect(satellites(b, 14, 3)).toHaveLength(3);
    expect(satellites(b, 14, 30)).toHaveLength(7);
  });
});

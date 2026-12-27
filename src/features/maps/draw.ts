import type { Placed } from './layout';

const WIDTHS = [[11, 5], [11, 5], [4.5, 2], [2.5, 1.5]];

/** A solid stroke from parent to child that narrows as it goes. */
export function branch(p: Placed, c: Placed): string {
  const side = c.side || 1;
  const x0 = p.depth === 0 ? p.x + side * p.w * 0.2 : p.x + side * (p.w / 2 - 3);
  const y0 = p.y; const x1 = c.x - side * (c.w / 2 - 3); const y1 = c.y;
  const mid = (x0 + x1) / 2;
  const [w0, w1] = WIDTHS[Math.min(c.depth, 3)];
  const top: string[] = []; const bottom: string[] = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18; const u = 1 - t;
    const x = u * u * u * x0 + 3 * u * u * t * mid + 3 * u * t * t * mid + t * t * t * x1;
    const y = u * u * u * y0 + 3 * u * u * t * y0 + 3 * u * t * t * y1 + t * t * t * y1;
    const dx = 3 * u * u * (mid - x0) + 3 * t * t * (x1 - mid);
    const dy = 6 * u * t * (y1 - y0);
    const len = Math.hypot(dx, dy) || 1; const half = (w0 + (w1 - w0) * t) / 2;
    const nx = (-dy / len) * half; const ny = (dx / len) * half;
    top.push(`${(x + nx).toFixed(1)} ${(y + ny).toFixed(1)}`); bottom.unshift(`${(x - nx).toFixed(1)} ${(y - ny).toFixed(1)}`);
  }
  return `M${top.join('L')}L${bottom.join('L')}Z`;
}

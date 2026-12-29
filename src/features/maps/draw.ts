import type { Placed } from './layout';

const WIDTHS = [[11, 5], [11, 5], [4, 2], [2.5, 2]];
/** Ideas two or more steps out sit on a coloured line instead of in a box, so the main branches stand out. */
export const lined = (n: Placed) => n.depth > 1 && n.hang === 'side';
/** The height at which a branch meets this idea. */
const join = (n: Placed) => (lined(n) ? n.y + n.h / 2 - 1 : n.y);

/** From parent to child: a solid limb that narrows as it goes, or a plain elbow inside a column. */
export function branch(p: Placed, c: Placed): string {
  if (c.hang === 'list') { const x = p.x - p.w / 2 + 12; const y0 = p.y + p.h / 2 - (p.depth > 1 ? 4 : 0); const x1 = c.x - c.w / 2 + 4; const r = 7; return `M${x - 1} ${y0}L${x - 1} ${c.y - r}Q${x - 1} ${c.y + 1} ${x + r} ${c.y + 1}L${x1} ${c.y + 1}L${x1} ${c.y - 1}L${x + r} ${c.y - 1}Q${x + 1} ${c.y - 1} ${x + 1} ${c.y - r}L${x + 1} ${y0}Z`; }
  if (c.hang === 'down') return limb(p.x, p.y + p.h / 2 - 4, c.x - c.w / 2 + Math.min(30, c.w / 2), c.y - c.h / 2 + 2, 7, 4, true);
  const side = c.side || 1; const [w0, w1] = WIDTHS[Math.min(c.depth, 3)];
  const x0 = p.depth === 0 ? p.x + side * p.w * 0.2 : p.x + side * (p.w / 2 - (lined(p) ? 0 : 3));
  return limb(x0, join(p), c.x - side * (c.w / 2 - (lined(c) ? 0 : 3)), join(c), w0, w1, false);
}
function limb(x0: number, y0: number, x1: number, y1: number, w0: number, w1: number, down: boolean): string {
  const mx = (x0 + x1) / 2; const my = (y0 + y1) / 2; const [ax, ay, bx, by] = down ? [x0, my, x1, my] : [mx, y0, mx, y1];
  const top: string[] = []; const bottom: string[] = [];
  for (let i = 0; i <= 18; i++) {
    const t = i / 18; const u = 1 - t; const at = (a: number, b: number, c: number, d: number) => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; const d1 = (a: number, b: number, c: number, d: number) => 3 * u * u * (b - a) + 6 * u * t * (c - b) + 3 * t * t * (d - c);
    const x = at(x0, ax, bx, x1); const y = at(y0, ay, by, y1); const dx = d1(x0, ax, bx, x1); const dy = d1(y0, ay, by, y1);
    const len = Math.hypot(dx, dy) || 1; const half = (w0 + (w1 - w0) * t) / 2; const nx = (-dy / len) * half; const ny = (dx / len) * half;
    top.push(`${(x + nx).toFixed(1)} ${(y + ny).toFixed(1)}`); bottom.unshift(`${(x - nx).toFixed(1)} ${(y - ny).toFixed(1)}`);
  }
  return `M${top.join('L')}L${bottom.join('L')}Z`;
}
/** A line between two ideas on different branches, bowed away from the centre, and the point where its words go. */
export function arc(a: Placed, b: Placed): { d: string; x: number; y: number } {
  const edge = (n: Placed, to: Placed) => { const dx = to.x - n.x; const dy = to.y - n.y; const k = Math.min(1, Math.min((n.w / 2 + 5) / (Math.abs(dx) || 1), (n.h / 2 + 5) / (Math.abs(dy) || 1))); return { x: n.x + dx * k, y: n.y + dy * k }; };
  const p = edge(a, b); const q = edge(b, a); const mx = (p.x + q.x) / 2; const my = (p.y + q.y) / 2; const len = Math.hypot(q.x - p.x, q.y - p.y) || 1; const bow = Math.min(70, len * 0.22); let nx = -(q.y - p.y) / len; let ny = (q.x - p.x) / len; if (nx * mx + ny * my < 0) { nx = -nx; ny = -ny; }
  const cx = mx + nx * bow * 2; const cy = my + ny * bow * 2; return { d: `M${p.x.toFixed(1)} ${p.y.toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${q.x.toFixed(1)} ${q.y.toFixed(1)}`, x: mx + nx * bow, y: my + ny * bow };
}

import type { MapNode, Slot } from '@/store/schema';

export interface Box { w: number; h: number; lines: string[] }
export type Measure = (node: MapNode, depth: number) => Box;
export interface Placed extends Box {
  id: string; node: MapNode; depth: number; parent?: string;
  /** 1 right of the centre, -1 left, 0 the centre itself */
  side: -1 | 0 | 1; slot: Slot;
  /** centre of the box */
  x: number; y: number;
}
export interface Bounds { x: number; y: number; w: number; h: number }
export type Mode = 'radial' | 'tree';

const rowGap = (depth: number) => (depth <= 1 ? 34 : 12);
const colGap = (depth: number) => (depth === 0 ? 80 : 48);

const slotOf = (n: MapNode, i: number, parent?: Slot): Slot => n.slot ?? parent ?? (((i % 8) + 1) as Slot);
const open = (n: MapNode) => (n.shut ? [] : n.kids);

/** Splits the centre's branches into a right run and a left run of near equal height, keeping their order. */
export function split(heights: number[]): number {
  const total = heights.reduce((a, b) => a + b, 0);
  let best = heights.length; let score = Infinity; let right = 0;
  for (let k = 0; k <= heights.length; k++) {
    const worst = Math.max(right, total - right);
    if (worst <= score) { score = worst; best = k; }
    right += heights[k] ?? 0;
  }
  return best;
}

/**
 * Every subtree gets its own horizontal band, and every child starts beyond its parent's far edge,
 * so no two boxes can overlap whatever their size.
 */
export function layout(root: MapNode, mode: Mode, measure: Measure): { nodes: Placed[]; bounds: Bounds } {
  const boxes = new Map<string, Box>(); const heights = new Map<string, number>();
  const size = (n: MapNode, depth: number): number => {
    const box = measure(n, depth); boxes.set(n.id, box);
    const kids = open(n);
    const sum = kids.reduce((a, k) => a + size(k, depth + 1), 0) + Math.max(0, kids.length - 1) * rowGap(depth + 1);
    const h = Math.max(box.h, sum); heights.set(n.id, h); return h;
  };
  size(root, 0);

  const nodes: Placed[] = [];
  const rb = boxes.get(root.id)!;
  nodes.push({ ...rb, id: root.id, node: root, depth: 0, side: 0, slot: 1, x: 0, y: 0 });

  const stack = (list: { n: MapNode; slot: Slot }[], parent: Placed, side: 1 | -1) => {
    const depth = parent.depth + 1;
    const total = list.reduce((a, c) => a + heights.get(c.n.id)!, 0) + Math.max(0, list.length - 1) * rowGap(depth);
    let top = parent.y - total / 2;
    for (const { n, slot } of list) {
      const h = heights.get(n.id)!; const box = boxes.get(n.id)!;
      const placed: Placed = { ...box, id: n.id, node: n, depth, parent: parent.id, side, slot, y: top + h / 2, x: parent.x + side * (parent.w / 2 + colGap(parent.depth) + box.w / 2) };
      nodes.push(placed);
      stack(open(n).map((k) => ({ n: k, slot: slotOf(k, 0, slot) })), placed, side);
      top += h + rowGap(depth);
    }
  };

  const first = open(root).map((n, i) => ({ n, slot: slotOf(n, i) }));
  const k = mode === 'tree' ? first.length : split(first.map((c) => heights.get(c.n.id)! + rowGap(1)));
  stack(first.slice(0, k), nodes[0], 1);
  stack(first.slice(k), nodes[0], -1);
  return { nodes, bounds: boundsOf(nodes) };
}

export function boundsOf(nodes: Placed[], pad = 24): Bounds {
  const x0 = Math.min(...nodes.map((n) => n.x - n.w / 2)) - pad; const x1 = Math.max(...nodes.map((n) => n.x + n.w / 2)) + pad;
  const y0 = Math.min(...nodes.map((n) => n.y - n.h / 2)) - pad; const y1 = Math.max(...nodes.map((n) => n.y + n.h / 2)) + pad;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** Greedy word wrap that also breaks words longer than the line. */
export function wrap(text: string, max: number, width: (s: string) => number): string[] {
  const lines: string[] = []; let line = '';
  for (let word of text.trim().split(/\s+/)) {
    const joined = line ? `${line} ${word}` : word;
    if (width(joined) <= max) { line = joined; continue; }
    if (line) lines.push(line);
    while (word.length > 1 && width(word) > max) {
      let n = word.length - 1; while (n > 1 && width(word.slice(0, n)) > max) n--;
      lines.push(word.slice(0, n)); word = word.slice(n);
    }
    line = word;
  }
  if (line || !lines.length) lines.push(line);
  return lines;
}

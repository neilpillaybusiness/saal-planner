import { describe, expect, it } from 'vitest';
import { neighbour } from '../src/features/maps/keys';
import { layout, split, wrap, type Measure, type Placed } from '../src/features/maps/layout';
import { addSibling, beside, connect, copy, find, foldTo, indent, liveLinks, move, outdent, progress, recolour, remove, reveal, setLink, shift } from '../src/features/maps/ops';
import { fromOutline, toOutline } from '../src/features/maps/outline';
import type { MapNode } from '../src/store/schema';

const measure: Measure = (n, depth) => {
  const lines = wrap(n.text || 'New idea', 180, (s) => s.length * 8);
  return { lines, w: Math.max(...lines.map((l) => l.length * 8)) + 20, h: lines.length * (depth ? 18 : 30) + 12 };
};
const node = (id: string, text = id, kids: MapNode[] = []): MapNode => ({ id, text, kids });
let seq = 0; const id = () => `n${seq++}`;

/** A lopsided, repeatable tree with long labels. */
function big(total: number): MapNode {
  const root = node('root', 'Centre'); const all = [root];
  for (let i = 1; i < total; i++) {
    const parent = all[(i * 7919) % Math.min(all.length, i < 8 ? 1 : all.length)];
    const child = node(`k${i}`, i % 5 === 0 ? 'A very long label that will certainly wrap onto several lines of text '.repeat(1 + (i % 3)) : i % 11 === 0 ? 'x'.repeat(90) : `Idea ${i}`);
    parent.kids.push(child); all.push(child);
  }
  return root;
}
const overlaps = (nodes: Placed[]) => {
  const hits: string[] = [];
  nodes.forEach((a, i) => nodes.slice(i + 1).forEach((b) => {
    if (Math.abs(a.x - b.x) * 2 < a.w + b.w - 0.01 && Math.abs(a.y - b.y) * 2 < a.h + b.h - 0.01) hits.push(`${a.id}/${b.id}`);
  }));
  return hits;
};

describe('layout', () => {
  for (const mode of ['radial', 'tree', 'columns'] as const) for (const n of [1, 2, 9, 64, 150]) {
    it(`${mode} with ${n} nodes never overlaps`, () => {
      const { nodes, bounds } = layout(big(n), mode, measure);
      expect(nodes).toHaveLength(n);
      expect(overlaps(nodes)).toEqual([]);
      for (const p of nodes) expect(p.x - p.w / 2).toBeGreaterThanOrEqual(bounds.x);
    });
  }
  it('balances branches left and right', () => {
    const root = node('r', 'r', Array.from({ length: 6 }, (_, i) => node(`b${i}`)));
    const sides = layout(root, 'radial', measure).nodes.map((n) => n.side);
    expect(sides.filter((s) => s === 1)).toHaveLength(3);
    expect(sides.filter((s) => s === -1)).toHaveLength(3);
    expect(layout(root, 'tree', measure).nodes.every((n) => n.side >= 0)).toBe(true);
  });
  it('splits by height, not by count', () => expect(split([300, 50, 50, 50])).toBe(1));
  it('hides folded branches and inherits colour', () => {
    const root = node('r', 'r', [{ ...node('a', 'a', [node('a1')]), slot: 4 }, { ...node('b', 'b', [node('b1')]), shut: 1 }]);
    const { nodes } = layout(root, 'tree', measure);
    expect(nodes.map((n) => n.id)).toEqual(['r', 'a', 'a1', 'b']);
    expect(nodes.find((n) => n.id === 'a1')!.slot).toBe(4);
  });
  it('breaks words longer than a line', () => expect(wrap('abcdefghij', 4, (s) => s.length)).toEqual(['abcd', 'efgh', 'ij']));
});

describe('tree edits', () => {
  const root = node('r', 'r', [node('a', 'a', [node('a1')]), node('b')]);
  it('adds, removes and reorders without mutating', () => {
    expect(addSibling(root, 'a', node('c')).kids.map((k) => k.id)).toEqual(['a', 'c', 'b']);
    expect(remove(root, 'a').kids.map((k) => k.id)).toEqual(['b']);
    expect(shift(root, 'b', -1).kids.map((k) => k.id)).toEqual(['b', 'a']);
    expect(root.kids.map((k) => k.id)).toEqual(['a', 'b']);
  });
  it('moves a branch but never into itself', () => {
    expect(find(move(root, 'a', 'b'), 'a1')!.depth).toBe(3);
    expect(move(root, 'a', 'a1')).toBe(root);
    expect(move(root, 'r', 'b')).toBe(root);
  });
  it('recolours a branch and clears colours below', () => {
    const next = recolour(recolour(root, 'a1', 2), 'a', 7);
    expect([find(next, 'a')!.node.slot, find(next, 'a1')!.node.slot]).toEqual([7, undefined]);
  });
  it('moves with the arrows', () => {
    const { nodes } = layout(root, 'tree', measure);
    expect(neighbour(nodes, 'a', 'ArrowRight')).toBe('a1');
    expect(neighbour(nodes, 'a', 'ArrowLeft')).toBe('r');
    expect(neighbour(nodes, 'a', 'ArrowDown')).toBe('b');
  });
});

describe('outline', () => {
  it('reads indents, bullets and done marks, and writes them back', () => {
    const t = fromOutline('Plan\n\t- One\n\t\t* [x] Sub\n  2. Two', id)!;
    expect(t.kids.map((k) => k.text)).toEqual(['One', 'Two']);
    expect(t.kids[0].kids[0]).toMatchObject({ text: 'Sub', done: 1 });
    expect(toOutline(fromOutline(toOutline(t), id)!)).toBe(toOutline(t));
  });
  it('wraps several top lines under one centre and reads headings', () => {
    expect(fromOutline('a\nb', id)!.kids).toHaveLength(2);
    expect(fromOutline('# T\n## H\n- x', id)!.kids[0].kids[0].text).toBe('x');
    expect(fromOutline('  \n', id)).toBeUndefined();
  });
});

describe('the new map', () => {
  const T = () => node('r', 'r', [node('a', 'a', [node('a1', 'a1', [node('a11')]), node('a2')]), node('b', 'b', [node('b1')]), node('c')]);
  const shape = (n: MapNode): string => n.id + (n.kids.length ? `(${n.kids.map(shape).join(' ')})` : '');
  it('puts a branch before or after another, and never inside itself', () => { expect(shape(beside(T(), 'c', 'a', 'before'))).toBe('r(c a(a1(a11) a2) b(b1))'); expect(shape(beside(T(), 'a2', 'b1', 'after'))).toBe('r(a(a1(a11)) b(b1 a2) c)'); const t = T(); expect(beside(t, 'a', 'a11', 'before')).toBe(t); expect(beside(t, 'a', 'b', 'before')).toBe(t); expect(beside(t, 'r', 'a', 'after')).toBe(t); });
  it('indents and outdents like any list', () => { expect(shape(indent(T(), 'b'))).toBe('r(a(a1(a11) a2 b(b1)) c)'); expect(shape(outdent(T(), 'a11'))).toBe('r(a(a1 a11 a2) b(b1) c)'); const t = T(); expect(indent(t, 'a')).toBe(t); expect(outdent(t, 'b')).toBe(t); });
  it('folds to a level, and opens the way to what is searched for', () => { const f = foldTo(T(), 1); expect(layout(f, 'tree', measure).nodes.map((n) => n.id)).toEqual(['r', 'a', 'b', 'c']); expect(layout(reveal(f, 'a11'), 'tree', measure).nodes.map((n) => n.id)).toEqual(['r', 'a', 'a1', 'a11', 'a2', 'b', 'c']); });
  it('joins two ideas once, forgets the line when an end goes, and keeps it in undo', () => { const l = connect(T(), 'a11', 'b1', 'x'); expect(liveLinks(l)).toHaveLength(1); expect(connect(l, 'b1', 'a11', 'y')).toBe(l); const t = T(); expect(connect(t, 'a', 'a1', 'z')).toBe(t); expect(connect(t, 'a', 'a', 'z')).toBe(t); expect(liveLinks(remove(l, 'b'))).toHaveLength(0); expect(liveLinks(setLink(l, 'x', { text: 'why' }))[0].text).toBe('why'); expect(liveLinks(setLink(l, 'x', null))).toHaveLength(0); });
  it('counts what is ticked at the ends of the branches', () => { const t = T(); t.kids[0].kids[1].done = 1; expect(progress(t)).toEqual({ done: 1, all: 4 }); expect(progress(node('x'))).toBeUndefined(); });
  it('copies with new ids and no ties to the first one', () => { const t = connect({ ...T(), kids: [{ ...node('a'), task: 'T1' }, node('b')] }, 'a', 'b', 'x'); const k = copy(t, id); expect(k.links).toBeUndefined(); expect(k.kids[0].task).toBeUndefined(); expect(k.kids[0].id).not.toBe('a'); });
  it('moves through columns with the arrows', () => { const { nodes } = layout(T(), 'columns', measure); expect(neighbour(nodes, 'r', 'ArrowDown')).toBeTruthy(); expect(neighbour(nodes, 'a', 'ArrowDown')).toBe('a1'); expect(neighbour(nodes, 'a', 'ArrowUp')).toBe('r'); expect(neighbour(nodes, 'a', 'ArrowRight')).toBe('b'); expect(neighbour(nodes, 'b1', 'ArrowLeft')).toBe('a1'); });
});

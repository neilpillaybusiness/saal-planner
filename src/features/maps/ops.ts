import type { MapLink, MapNode, Slot } from '@/store/schema';

export interface Found { node: MapNode; parent?: MapNode; index: number; depth: number }
export function find(root: MapNode, id: string, depth = 0, parent?: MapNode, index = 0): Found | undefined {
  if (root.id === id) return { node: root, parent, index, depth };
  for (let i = 0; i < root.kids.length; i++) { const f = find(root.kids[i], id, depth + 1, root, i); if (f) return f; }
}
export function update(root: MapNode, id: string, fn: (n: MapNode) => MapNode): MapNode {
  if (root.id === id) return fn(root);
  let changed = false;
  const kids = root.kids.map((k) => { const n = update(k, id, fn); if (n !== k) changed = true; return n; });
  return changed ? { ...root, kids } : root;
}
export const addChild = (root: MapNode, pid: string, child: MapNode) => update(root, pid, (n) => ({ ...n, shut: undefined, kids: [...n.kids, child] }));
export function addSibling(root: MapNode, id: string, sib: MapNode): MapNode {
  const f = find(root, id); if (!f?.parent) return addChild(root, root.id, sib);
  return update(root, f.parent.id, (p) => ({ ...p, kids: [...p.kids.slice(0, f.index + 1), sib, ...p.kids.slice(f.index + 1)] }));
}
export function remove(root: MapNode, id: string): MapNode {
  const f = find(root, id); if (!f?.parent) return root;
  return update(root, f.parent.id, (p) => ({ ...p, kids: p.kids.filter((k) => k.id !== id) }));
}
/** A free colour for a new branch off the centre. */
export function freeSlot(root: MapNode): Slot {
  const used = root.kids.map((k, i) => k.slot ?? ((i % 8) + 1));
  const count = (s: number) => used.filter((u) => u === s).length;
  return ([1, 2, 3, 4, 5, 6, 7, 8] as Slot[]).reduce((a, b) => (count(b) < count(a) ? b : a));
}
const plain = (n: MapNode): MapNode => ({ ...n, slot: undefined, kids: n.kids.map(plain) });
export const recolour = (root: MapNode, id: string, slot: Slot) => update(root, id, (n) => ({ ...n, slot, kids: n.kids.map(plain) }));
/** Moves a branch under another node. Returns the same tree if that is not possible. */
export function move(root: MapNode, id: string, to: string): MapNode {
  const f = find(root, id);
  if (!f?.parent || f.parent.id === to || find(f.node, to) || !find(root, to)) return root;
  const cut = remove(root, id);
  const branch = to === root.id ? { ...f.node, slot: f.node.slot ?? freeSlot(cut) } : plain(f.node);
  return addChild(cut, to, branch);
}
export function shift(root: MapNode, id: string, by: number): MapNode {
  const f = find(root, id); if (!f?.parent) return root;
  const j = f.index + by; if (j < 0 || j >= f.parent.kids.length) return root;
  return update(root, f.parent.id, (p) => { const kids = [...p.kids]; kids.splice(f.index, 1); kids.splice(j, 0, f.node); return { ...p, kids }; });
}
export const count = (n: MapNode): number => n.kids.reduce((a, k) => a + 1 + count(k), 0);

/** How much under this idea is ticked. Counts the ends of the branches, where the doing is. */
export function progress(n: MapNode): { done: number; all: number } | undefined {
  if (!n.kids.length) return; const ends = (k: MapNode): MapNode[] => (k.kids.length ? k.kids.flatMap(ends) : [k]); const all = n.kids.flatMap(ends); return { done: all.filter((k) => k.done).length, all: all.length };
}
/** Puts a branch just before or after another idea, under the same parent. */
export function beside(root: MapNode, id: string, ref: string, where: 'before' | 'after'): MapNode {
  const f = find(root, id); const r = find(root, ref); if (!f?.parent || !r?.parent || id === ref || find(f.node, ref)) return root;
  const cut = remove(root, id); const to = find(cut, ref)!; const node = to.parent!.id === root.id ? { ...f.node, slot: f.node.slot ?? freeSlot(cut) } : f.parent.id === to.parent!.id ? f.node : plain(f.node); const at = to.index + (where === 'after' ? 1 : 0);
  const next = update(cut, to.parent!.id, (p) => ({ ...p, kids: [...p.kids.slice(0, at), node, ...p.kids.slice(at)] })); return f.parent.id === to.parent!.id && find(next, id)!.index === f.index ? root : next;
}
/** Under the idea above it, as Tab does in any list. */
export function indent(root: MapNode, id: string): MapNode { const f = find(root, id); const up = f?.parent?.kids[f.index - 1]; return up ? move(root, id, up.id) : root; }
/** Out to its parent's level, just after the parent. */
export function outdent(root: MapNode, id: string): MapNode { const f = find(root, id); return f?.parent && f.parent.id !== root.id ? beside(root, id, f.parent.id, 'after') : root; }
/** Opens every folded branch on the way to an idea. */
export function reveal(root: MapNode, id: string): MapNode { let next = root; for (let f = find(root, id)?.parent; f; f = find(root, f.id)?.parent) if (f.shut) next = update(next, f.id, (n) => ({ ...n, shut: undefined })); return next; }
/** Shows this many levels and folds the rest. */
export function foldTo(root: MapNode, levels: number): MapNode { const walk = (n: MapNode, d: number): MapNode => { const shut = d > 0 && d >= levels && n.kids.length ? (1 as const) : undefined; return { ...n, shut, kids: n.kids.map((k) => walk(k, d + 1)) }; }; return walk(root, 0); }
export const flatten = (n: MapNode, depth = 0, parent?: MapNode): { node: MapNode; depth: number; parent?: MapNode }[] => [{ node: n, depth, parent }, ...n.kids.flatMap((k) => flatten(k, depth + 1, n))];
/** A copy with ids of its own, which is linked to nothing. */
export const copy = (n: MapNode, id: () => string): MapNode => { const { links: _, task: _t, goal: _g, ...rest } = n; return { ...rest, id: id(), kids: n.kids.map((k) => copy(k, id)) }; };
export const connect = (root: MapNode, a: string, b: string, id: string): MapNode => { const has = (root.links ?? []).some((l) => (l.a === a && l.b === b) || (l.a === b && l.b === a)); const fa = find(root, a); const fb = find(root, b); return has || !fa || !fb || a === b || fa.parent?.id === b || fb.parent?.id === a ? root : { ...root, links: [...(root.links ?? []), { id, a, b }] }; };
export const setLink = (root: MapNode, id: string, p: Partial<MapLink> | null): MapNode => ({ ...root, links: (root.links ?? []).flatMap((l) => (l.id !== id ? [l] : p ? [{ ...l, ...p }] : [])) });
/** Lines whose two ends are both still on the map. */
export const liveLinks = (root: MapNode): MapLink[] => (root.links ?? []).filter((l) => find(root, l.a) && find(root, l.b));

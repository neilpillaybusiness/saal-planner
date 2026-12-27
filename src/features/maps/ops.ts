import type { MapNode, Slot } from '@/store/schema';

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

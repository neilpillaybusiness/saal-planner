import type { Placed } from './layout';

/** The node an arrow key should move to: inwards, outwards, or the nearest one above or below. */
export function neighbour(nodes: Placed[], id: string, key: string): string | undefined {
  const me = nodes.find((n) => n.id === id); if (!me) return;
  const nearest = (list: Placed[]) => list.sort((a, b) => Math.abs(a.y - me.y) - Math.abs(b.y - me.y))[0]?.id;
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const dir = key === 'ArrowRight' ? 1 : -1;
    if (me.side === 0) return nearest(nodes.filter((n) => n.parent === me.id && n.side === dir));
    return dir === me.side ? nearest(nodes.filter((n) => n.parent === me.id)) : me.parent;
  }
  const up = key === 'ArrowUp';
  return nearest(nodes.filter((n) => n.depth === me.depth && n.side === me.side && (up ? n.y < me.y : n.y > me.y)));
}

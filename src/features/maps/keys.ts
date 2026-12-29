import type { Placed } from './layout';

/** The node an arrow key should move to: inwards, outwards, or the nearest one above or below. */
export function neighbour(nodes: Placed[], id: string, key: string): string | undefined {
  const me = nodes.find((n) => n.id === id); if (!me) return;
  if (nodes.some((n) => n.hang !== 'side')) return columns(nodes, me, key);
  const nearest = (list: Placed[]) => list.sort((a, b) => Math.abs(a.y - me.y) - Math.abs(b.y - me.y))[0]?.id;
  if (key === 'ArrowLeft' || key === 'ArrowRight') {
    const dir = key === 'ArrowRight' ? 1 : -1;
    if (me.side === 0) return nearest(nodes.filter((n) => n.parent === me.id && n.side === dir));
    return dir === me.side ? nearest(nodes.filter((n) => n.parent === me.id)) : me.parent;
  }
  const up = key === 'ArrowUp';
  return nearest(nodes.filter((n) => n.depth === me.depth && n.side === me.side && (up ? n.y < me.y : n.y > me.y)));
}
/** In columns: up and down follow the list, left and right go to the column next door. */
function columns(nodes: Placed[], me: Placed, key: string): string | undefined {
  const near = (list: Placed[], by: (n: Placed) => number) => list.sort((a, b) => by(a) - by(b))[0]?.id; const top = (n: Placed): Placed => (n.depth <= 1 ? n : top(nodes.find((k) => k.id === n.parent)!)); const heads = nodes.filter((n) => n.depth === 1);
  if (me.depth === 0) return key === 'ArrowUp' ? undefined : near(key === 'ArrowDown' ? heads : heads.filter((n) => (key === 'ArrowLeft' ? n.x < 0 : n.x > 0)), (n) => Math.abs(n.x));
  const mine = top(me); const col = nodes.filter((n) => n.depth > 0 && top(n).id === mine.id);
  if (key === 'ArrowUp') return near(col.filter((n) => n.y < me.y), (n) => me.y - n.y) ?? nodes[0].id; if (key === 'ArrowDown') return near(col.filter((n) => n.y > me.y), (n) => n.y - me.y);
  const next = heads[heads.findIndex((n) => n.id === mine.id) + (key === 'ArrowRight' ? 1 : -1)]; return next && near(nodes.filter((n) => n.depth > 0 && top(n).id === next.id), (n) => Math.abs(n.y - me.y));
}

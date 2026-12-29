import { useRef, useState, type Dispatch, type PointerEvent, type SetStateAction } from 'react';
import type { Placed } from './layout';
import { zoomAt, type View } from './useView';

export type Where = 'in' | 'before' | 'after';
export interface Drag { id: string; x: number; y: number; over?: string; where: Where }
interface Props { nodes: Placed[]; view: View; setView: Dispatch<SetStateAction<View>>; onSelect: (id: string | undefined) => void; onRename: (id: string) => void; onDrop: (id: string, to: string, where: Where) => void; /** two taps on empty space */ onBlank: () => void }

/** One finger pans or drags a node, two fingers pinch, two taps rename. */
export function usePointers({ nodes, view, setView, onSelect, onRename, onDrop, onBlank }: Props) {
  const points = useRef(new Map<number, { x: number; y: number }>());
  const press = useRef<{ node?: string; x: number; y: number; moved: boolean }>(undefined);
  const tap = useRef({ id: '', at: 0 });
  const [drag, setDrag] = useState<Drag>();

  const local = (e: PointerEvent<Element>) => { const r = e.currentTarget.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button > 0) return;
    const p = local(e); points.current.set(e.pointerId, p); e.currentTarget.setPointerCapture(e.pointerId);
    const node = (e.target as Element).closest('[data-node]')?.getAttribute('data-node') ?? undefined;
    press.current = points.current.size === 1 ? { node, ...p, moved: false } : undefined;
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const old = points.current.get(e.pointerId); if (!old) return;
    const p = local(e);
    const [a, b] = [...points.current.keys()].filter((k) => k !== e.pointerId).map((k) => points.current.get(k)!);
    points.current.set(e.pointerId, p);
    if (a && !b) {
      const was = Math.hypot(old.x - a.x, old.y - a.y) || 1; const is = Math.hypot(p.x - a.x, p.y - a.y);
      setView((v) => zoomAt({ ...v, x: v.x + (p.x - old.x) / 2, y: v.y + (p.y - old.y) / 2 }, (p.x + a.x) / 2, (p.y + a.y) / 2, is / was));
      return;
    }
    const s = press.current; if (!s) return;
    if (!s.moved && Math.hypot(p.x - s.x, p.y - s.y) < 6) return;
    s.moved = true;
    const dragged = s.node ? nodes.find((n) => n.id === s.node) : undefined;
    if (!dragged || !dragged.parent) { setView((v) => ({ ...v, x: v.x + p.x - old.x, y: v.y + p.y - old.y })); return; }
    const x = (p.x - view.x) / view.k; const y = (p.y - view.y) / view.k;
    const under = new Set([dragged.id]); for (const n of nodes) if (n.parent && under.has(n.parent)) under.add(n.id);
    const hit = nodes.find((n) => !under.has(n.id) && Math.abs(x - n.x) <= n.w / 2 + 10 && Math.abs(y - n.y) <= n.h / 2 + 7); const part = hit ? (y - hit.y) / (hit.h / 2 + 7) : 0; const cols = hit?.hang === 'down'; const across = hit && cols ? (x - hit.x) / (hit.w / 2 + 10) : 0;
    // The middle of an idea takes the branch in. Its edges make room beside it.
    setDrag({ id: dragged.id, x, y, over: hit?.id, where: !hit?.parent ? 'in' : cols ? (across < -0.6 ? 'before' : across > 0.6 ? 'after' : 'in') : part < -0.45 ? 'before' : part > 0.45 ? 'after' : 'in' });
  };
  const up = (e: PointerEvent<SVGSVGElement>) => {
    points.current.delete(e.pointerId);
    const s = press.current; press.current = undefined;
    if (drag) { if (drag.over) onDrop(drag.id, drag.over, drag.where); setDrag(undefined); return; }
    if (!s || s.moved || e.type === 'pointercancel') return;
    onSelect(s.node);
    const id = s.node ?? '-'; if (tap.current.id === id && e.timeStamp - tap.current.at < 350) { tap.current = { id: '', at: 0 }; if (s.node) onRename(s.node); else onBlank(); return; }
    tap.current = { id, at: e.timeStamp };
  };
  return { drag, handlers: { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up } };
}

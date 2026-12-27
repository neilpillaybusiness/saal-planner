import { useRef, useState, type Dispatch, type PointerEvent, type SetStateAction } from 'react';
import type { Placed } from './layout';
import { zoomAt, type View } from './useView';

export interface Drag { id: string; x: number; y: number; over?: string }
interface Props { nodes: Placed[]; view: View; setView: Dispatch<SetStateAction<View>>; onSelect: (id: string | undefined) => void; onRename: (id: string) => void; onDrop: (id: string, to: string) => void }

/** One finger pans or drags a node, two fingers pinch, two taps rename. */
export function usePointers({ nodes, view, setView, onSelect, onRename, onDrop }: Props) {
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
    const over = nodes.find((n) => n.id !== dragged.id && Math.abs(x - n.x) <= n.w / 2 && Math.abs(y - n.y) <= n.h / 2)?.id;
    setDrag({ id: dragged.id, x, y, over });
  };
  const up = (e: PointerEvent<SVGSVGElement>) => {
    points.current.delete(e.pointerId);
    const s = press.current; press.current = undefined;
    if (drag) { if (drag.over) onDrop(drag.id, drag.over); setDrag(undefined); return; }
    if (!s || s.moved || e.type === 'pointercancel') return;
    onSelect(s.node);
    if (!s.node) return;
    if (tap.current.id === s.node && e.timeStamp - tap.current.at < 350) onRename(s.node);
    tap.current = { id: s.node, at: e.timeStamp };
  };
  return { drag, handlers: { onPointerDown: down, onPointerMove: move, onPointerUp: up, onPointerCancel: up } };
}

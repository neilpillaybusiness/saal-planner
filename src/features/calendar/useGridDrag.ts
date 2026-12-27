import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react';
import { add, diff, type ISO } from '@/lib/date';

/** Anything on the grid that can be moved: an event occurrence or a timed task. */
export interface DragItem { key: string; date: ISO; start: number; end: number }
export interface Ghost { kind: 'create' | 'move' | 'resize'; item?: DragItem; date: ISO; start: number; end: number }
interface Gesture { kind: Ghost['kind']; item?: DragItem; day: ISO; min: number; x: number; y: number; active: boolean; touch: boolean; ghost?: Ghost; off: () => void }

const snap = (m: number) => Math.round(m / 15) * 15;
const HOLD = 350;

/**
 * Pointer gestures on the time grid. Mouse and pen drag straight away; touch needs a long press,
 * so an ordinary swipe still scrolls. `commit` gets the final shape.
 */
export function useGridDrag(scroller: RefObject<HTMLElement | null>, commit: (g: Ghost) => void) {
  const [ghost, setGhost] = useState<Ghost>();
  const g = useRef<Gesture | undefined>(undefined);
  const dragged = useRef(false);

  useEffect(() => {
    const el = scroller.current!;
    // Has to be registered before the finger lands for the browser to let us stop the scroll.
    const hold = (e: TouchEvent) => { if (g.current?.active) e.preventDefault(); };
    el.addEventListener('touchmove', hold, { passive: false });
    return () => { el.removeEventListener('touchmove', hold); g.current?.off(); };
  }, [scroller]);

  const read = (x: number, y: number) => {
    const cols = [...scroller.current!.querySelectorAll<HTMLElement>('[data-col]')];
    const col = cols.find((c) => x < c.getBoundingClientRect().right) ?? cols[cols.length - 1];
    const r = col.getBoundingClientRect();
    return { day: col.dataset.col as ISO, min: Math.min(1440, Math.max(0, ((y - r.top) / r.height) * 1440)) };
  };

  const shape = (s: Gesture, x: number, y: number): Ghost => {
    const at = read(x, y);
    if (s.kind === 'create') {
      const a = Math.min(1425, Math.floor(s.min / 15) * 15); const b = snap(at.min);
      return { kind: 'create', date: s.day, start: Math.min(a, b), end: Math.max(a, b, Math.min(a, b) + 15) };
    }
    const o = s.item!; const { start, end } = o;
    if (s.kind === 'resize') return { kind: 'resize', item: o, date: o.date, start, end: Math.max(start + 15, snap(at.min)) };
    const len = Math.max(15, end - start);
    const next = Math.min(1440 - len, Math.max(0, snap(start + at.min - s.min)));
    return { kind: 'move', item: o, date: add(o.date, diff(at.day, s.day)), start: next, end: next + len };
  };

  const begin = (e: PointerEvent, kind: Ghost['kind'], item?: DragItem) => {
    if (e.button || g.current) return;
    e.stopPropagation();
    const touch = e.pointerType === 'touch';
    const at = read(e.clientX, e.clientY);
    const s: Gesture = { kind, item, day: at.day, min: at.min, x: e.clientX, y: e.clientY, active: false, touch, off: () => {} };
    g.current = s; dragged.current = false;
    const show = (x: number, y: number) => { s.ghost = shape(s, x, y); setGhost(s.ghost); };
    const start = (x: number, y: number) => { s.active = true; dragged.current = true; show(x, y); };
    const timer = touch && kind !== 'resize' ? setTimeout(() => { navigator.vibrate?.(10); start(s.x, s.y); }, HOLD) : undefined;
    const move = (m: globalThis.PointerEvent) => {
      if (s.active) return show(m.clientX, m.clientY);
      const far = Math.hypot(m.clientX - s.x, m.clientY - s.y);
      if (timer !== undefined) { if (far > 8) stop(); } else if (far > 4 || kind === 'resize') start(m.clientX, m.clientY);
    };
    const up = () => {
      const done = s.ghost; const click = !s.active && !s.touch && kind === 'create';
      stop();
      // the click that ends a drag arrives before this; a later keyboard press must not be swallowed
      setTimeout(() => (dragged.current = false));
      if (done) commit(done);
      else if (click) { const a = Math.min(1380, Math.floor(s.min / 30) * 30); commit({ kind: 'create', date: s.day, start: a, end: a + 60 }); }
    };
    const key = (k: KeyboardEvent) => { if (k.key === 'Escape') { stop(); setTimeout(() => (dragged.current = false)); } };
    const menu = (m: Event) => { if (s.touch) m.preventDefault(); };
    function stop() {
      clearTimeout(timer); g.current = undefined; setGhost(undefined);
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', stop);
      window.removeEventListener('keydown', key); window.removeEventListener('contextmenu', menu);
    }
    s.off = stop;
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', stop);
    window.addEventListener('keydown', key); window.addEventListener('contextmenu', menu);
    if (!touch) e.preventDefault();
  };

  return { ghost, begin, /** true right after a drag, so the click that follows can be ignored */ dragged };
}

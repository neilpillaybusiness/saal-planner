import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { Bounds } from './layout';

export interface View { x: number; y: number; k: number }
const clamp = (k: number) => Math.min(2.5, Math.max(0.15, k));
/** Zoom by `f` keeping the screen point (px, py) still. */
export const zoomAt = (v: View, px: number, py: number, f: number): View => {
  const k = clamp(v.k * f); const r = k / v.k;
  return { k, x: px - (px - v.x) * r, y: py - (py - v.y) * r };
};

export function useView(box: RefObject<HTMLDivElement | null>) {
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const bounds = useRef<Bounds>({ x: 0, y: 0, w: 1, h: 1 });
  /** `anchor` keeps the map readable on a phone: it starts at the centre node instead of shrinking to fit. */
  const fit = useCallback((b: Bounds = bounds.current, anchor = false) => {
    const el = box.current; if (!el) return;
    const r = el.getBoundingClientRect(); const W = r.width; const H = r.height - (Number(el.dataset.inset) || 0);
    if (W < 1 || H < 1) return;
    const all = Math.min((W - 48) / b.w, (H - 48) / b.h, 1.25);
    const k = clamp(anchor ? Math.max(all, 0.75) : all);
    const wide = b.w * k > W;
    setView({ k, x: wide && anchor ? 8 - b.x * k : (W - b.w * k) / 2 - b.x * k, y: b.h * k > H && anchor ? H / 2 : (H - b.h * k) / 2 - b.y * k });
  }, [box]);
  const zoom = useCallback((f: number) => { const r = box.current?.getBoundingClientRect(); if (r) setView((v) => zoomAt(v, r.width / 2, r.height / 2, f)); }, [box]);
  useEffect(() => {
    const el = box.current; if (!el) return;
    const wheel = (e: WheelEvent) => {
      e.preventDefault(); const r = el.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) setView((v) => zoomAt(v, e.clientX - r.left, e.clientY - r.top, Math.exp(-Math.max(-40, Math.min(40, e.deltaY)) * 0.01)));
      else setView((v) => ({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY }));
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [box]);
  return { view, setView, fit, zoom, bounds };
}

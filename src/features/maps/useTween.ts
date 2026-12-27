import { useEffect, useRef, useState } from 'react';
import type { Placed } from './layout';

/** Glides nodes from where they were to where the new layout puts them. New ones grow out of their parent. */
export function useTween(target: Placed[]): Placed[] {
  const [shown, setShown] = useState(target);
  const last = useRef(target);
  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.dataset.motion === 'calm';
    const from = new Map(last.current.map((n) => [n.id, n]));
    if (still) { last.current = target; setShown(target); return; }
    let raf = 0; const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, Math.max(0, (t - t0) / 260)); const e = 1 - (1 - p) ** 3;
      const next = target.map((n) => { const a = from.get(n.id) ?? from.get(n.parent ?? '') ?? n; return { ...n, x: a.x + (n.x - a.x) * e, y: a.y + (n.y - a.y) * e }; });
      last.current = next; setShown(next);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return shown;
}

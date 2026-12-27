import { useEffect, useMemo, useState } from 'react';
import { useSettings } from '@/store/store';
import { wrap, type Measure } from './layout';

// People's own words, so the body face and never forced into capitals.
export const TYPE = [
  { size: 21, line: 26, max: 220, padX: 28, padY: 18, weight: 750 },
  { size: 16, line: 20, max: 180, padX: 18, padY: 11, weight: 650 },
  { size: 14, line: 18, max: 190, padX: 15, padY: 9, weight: 550 },
];
export const typeFor = (depth: number) => TYPE[Math.min(depth, 2)];
export const textStyle = (depth: number): React.CSSProperties => {
  const t = typeFor(depth);
  return { fontFamily: 'var(--body)', fontWeight: t.weight, fontSize: t.size };
};
export const PLACEHOLDER = 'New idea';
export const DONE_W = 18;

/** Text widths come from a hidden SVG, so wrapping matches what is painted, stretched faces included. */
function measurer(): Measure {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg'); svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('class', 'maps-ruler');
  const text = document.createElementNS(ns, 'text'); svg.append(text);
  const cache = new Map<string, number>();
  return (node, depth) => {
    const t = typeFor(depth); if (!svg.isConnected) document.body.append(svg);
    Object.assign(text.style, textStyle(depth), { fontSize: `${t.size}px`, fontWeight: String(textStyle(depth).fontWeight) });
    const width = (s: string) => {
      const k = `${depth > 1 ? 2 : depth}|${s}`; let w = cache.get(k);
      if (w === undefined) { text.textContent = s; w = text.getComputedTextLength(); cache.set(k, w); }
      return w;
    };
    const lines = wrap(node.text || PLACEHOLDER, t.max, width);
    const extra = node.done ? DONE_W : 0;
    return { lines, w: Math.ceil(Math.max(28, ...lines.map(width))) + t.padX * 2 + extra, h: lines.length * t.line + t.padY * 2 };
  };
}

/** A fresh measure whenever the typeface or size changes, or a font finishes loading. */
export function useMeasure(): Measure {
  const s = useSettings(); const [loaded, setLoaded] = useState(0);
  useEffect(() => {
    const again = () => setLoaded((n) => n + 1);
    const t = setTimeout(() => void document.fonts.ready.then(again), 150);
    document.fonts.addEventListener('loadingdone', again);
    return () => { clearTimeout(t); document.fonts.removeEventListener('loadingdone', again); };
  }, [s.fontHead, s.fontBody]);
  return useMemo(measurer, [s.fontHead, s.fontBody, s.scale, loaded]);
}

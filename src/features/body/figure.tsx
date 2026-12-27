import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { useSettings } from '@/store/store';
import { bounds, frameAt, shapes, type Held } from './figure-math';
import { moveOf } from './moves';
import { POSES } from './poses';
import './body.css';

const mq = typeof window === 'undefined' ? null : window.matchMedia('(prefers-reduced-motion: reduce)');
const useReduced = () => useSyncExternalStore((f) => { mq?.addEventListener('change', f); return () => mq?.removeEventListener('change', f); }, () => !!mq?.matches);
/** True when the person asked for less movement, in the app or on the device. */
export function useCalm() { const s = useSettings(); const r = useReduced(); return r || s.motion === 'calm'; }

interface DrawProps { id: string; /** 0–1 through one repetition */ u: number; mirror?: boolean; gear?: Held; label?: string }

/** One drawing of the figure doing a move. */
export function Figure({ id, u, mirror, gear, label }: DrawProps) {
  const anim = POSES[id]; const mv = moveOf(id); const held = mv.weighted ? (gear ?? 'dumbbell') : undefined;
  const box = useMemo(() => {
    const b = bounds(anim.keys, anim.view);
    const w = Math.max(200, b.x2 - b.x1 + 16); const top = Math.min(-132, b.y1 - 6);
    return { x: (b.x1 + b.x2) / 2 - w / 2, y: top, w, h: 14 - top, mid: (b.x1 + b.x2) / 2 };
  }, [anim]);
  const drawn = shapes(frameAt(anim.keys, u, anim.view), anim.view, held);
  return (
    <svg className="body-figure" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} role={label === '' ? undefined : 'img'} aria-hidden={label === '' || undefined} aria-label={label === '' ? undefined : label ?? `Figure doing ${mv.name.toLowerCase()}`}>
      <ellipse className="body-shadow" cx={box.mid} cy={3} rx={box.w * 0.34} ry={5} />
      <line className="body-floor" x1={box.x + box.w * 0.06} x2={box.x + box.w * 0.94} y1={2} y2={2} />
      <g transform={mirror ? `translate(${box.mid * 2} 0) scale(-1 1)` : undefined}>
        {anim.prop === 'wall' && <rect className="body-prop" x={-43} y={-140} width={8} height={141} rx={4} />}
        {anim.prop === 'chair' && <g className="body-prop"><rect x={-46} y={-42} width={34} height={6} rx={3} /><rect x={-46} y={-82} width={6} height={83} /><rect x={-18} y={-37} width={5} height={38} /></g>}
        {anim.prop === 'step' && <rect className="body-prop" x={12} y={-32} width={52} height={33} rx={6} />}
        {drawn.map((s, i) => <path key={i} d={s.d} className={`fig-${s.c}${s.far ? ' fig-far' : ''}`} />)}
      </g>
    </svg>
  );
}

/** Seconds since mount, driven by requestAnimationFrame so reduced-motion CSS can't freeze it. */
export function useTicker(on: boolean, onTick: (dt: number) => void) {
  useEffect(() => {
    if (!on) return;
    let raf = 0; let last = performance.now();
    const run = (t: number) => { onTick(Math.min(0.1, Math.max(0, (t - last) / 1000))); last = t; raf = requestAnimationFrame(run); };
    raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [on, onTick]);
}

/** Keyframe position (0–1) for a given key index. */
export const keyAt = (id: string, i: number) => i / POSES[id].keys.length;

/** The two key positions side by side, for calm mode. */
export function Pair({ id, mirror, gear }: Omit<DrawProps, 'u' | 'label'>) {
  const [a, b] = POSES[id].pair; const name = moveOf(id).name.toLowerCase();
  return <div className="body-pair"><Figure id={id} u={keyAt(id, a)} mirror={mirror} gear={gear} label={`${name}, first position`} /><Figure id={id} u={keyAt(id, b)} mirror={mirror} gear={gear} label={`${name}, second position`} /></div>;
}

/** A looping demonstration, or the two positions when motion is reduced. */
export function Demo({ id }: { id: string }) {
  const calm = useCalm(); const [t, setT] = useState(0);
  const tick = useMemo(() => (dt: number) => setT((x) => x + dt), []);
  useTicker(!calm, tick);
  if (calm) return <Pair id={id} />;
  return <Figure id={id} u={t / moveOf(id).pace} />;
}

import { MoonIcon } from '@phosphor-icons/react/dist/csr/Moon';
import { SunIcon } from '@phosphor-icons/react/dist/csr/Sun';
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { clock } from '@/lib/date';
import { fillRef } from '@/ui/motion';
import { AXIS_SPAN, fromAxis, onAxis, shiftNight, slept, snap, span, wrap, type Night } from './sleep';

type Mode = 'bed' | 'wake' | 'all';
export const moveNight = (v: Night, mode: Mode, delta: number): Night => {
  if (mode === 'all') return shiftNight(v.bed, v.wake, delta);
  const [a, b] = span(v.bed, v.wake);
  if (mode === 'bed') return { bed: snap(fromAxis(Math.min(b - 30, a + delta))), wake: v.wake };
  return { bed: v.bed, wake: snap(fromAxis(Math.max(a + 30, b + delta))) };
};

const C = 100; const R = 82;
/** 6pm sits bottom left, noon bottom right, three quarters of a turn apart. */
const angle = (o: number) => ((135 + (o / AXIS_SPAN) * 270) * Math.PI) / 180;
const at = (o: number, r = R): [number, number] => [C + Math.cos(angle(o)) * r, C + Math.sin(angle(o)) * r];
const arc = (a: number, b: number) => `M${at(a).join(' ')}A${R} ${R} 0 ${((b - a) / AXIS_SPAN) * 270 > 180 ? 1 : 0} 1 ${at(b).join(' ')}`;

/** A night as a dial from evening to noon. Drag either handle, or the arc to move the whole night. */
export function SleepDial({ value, onChange, h24, draft, target, children }: { value: Night; onChange: (v: Night) => void; h24: boolean; draft?: boolean; /** minutes */ target: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null); const drag = useRef<{ mode: Mode; from: Night; o: number } | null>(null);
  const [held, setHeld] = useState<Mode | null>(null); const id = useId().replace(/\W/g, '');
  const [a, b] = span(value.bed, value.wake);
  const pointerAt = (e: PointerEvent) => {
    const r = box.current!.getBoundingClientRect();
    const deg = (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI;
    const rel = (deg - 135 + 720) % 360;
    return ((rel > 270 ? (rel > 315 ? 0 : 270) : rel) / 270) * AXIS_SPAN;
  };
  const down = (mode: Mode) => (e: PointerEvent<Element>) => {
    e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId); (e.currentTarget as HTMLElement).focus?.();
    drag.current = { mode, from: value, o: mode === 'bed' ? a : mode === 'wake' ? b : pointerAt(e) }; setHeld(mode);
  };
  const move = (e: PointerEvent) => {
    const d = drag.current; if (!d) return;
    const delta = Math.round((pointerAt(e) - d.o) / 5) * 5;
    if (delta) onChange(moveNight(d.from, d.mode, delta));
  };
  const up = () => { drag.current = null; setHeld(null); };
  const keys = (mode: Mode) => (e: KeyboardEvent) => {
    const d = ({ ArrowLeft: -5, ArrowDown: -5, ArrowRight: 5, ArrowUp: 5, PageDown: -30, PageUp: 30 } as Record<string, number>)[e.key];
    if (d) { e.preventDefault(); onChange(moveNight(value, e.shiftKey ? 'all' : mode, d)); }
  };
  const bind = (mode: Mode) => ({ onPointerDown: down(mode), onPointerMove: move, onPointerUp: up, onPointerCancel: up });
  const handle = (mode: 'bed' | 'wake', o: number, min: number, name: string) => {
    const [x, y] = at(o); const I = mode === 'bed' ? MoonIcon : SunIcon;
    return <div role="slider" tabIndex={0} className={`body-handle ${held === mode ? 'held' : ''}`} style={{ left: `${x / 2}%`, top: `${y / 2}%` }} aria-label={name} aria-describedby={`h${id}`} aria-valuemin={0} aria-valuemax={AXIS_SPAN} aria-valuenow={o} aria-valuetext={clock(min, h24)} title={`${name} ${clock(min, h24)}`} onKeyDown={keys(mode)} {...bind(mode)}><i><I size={12} weight="fill" aria-hidden /></i></div>;
  };
  const goal = Math.min(AXIS_SPAN, a + target);
  const off = onAxis(value.bed) !== wrap(value.bed - 1080) || a + slept(value.bed, value.wake) > AXIS_SPAN;
  return (
    <div className="body-dial-wrap">
      <div className={`body-dial ${draft ? 'draft' : ''}`} data-dragging={held ? '' : undefined} ref={box}>
        <svg viewBox="0 0 200 200" aria-hidden>
          <path d={arc(0, AXIS_SPAN)} className="body-dial-track" />
          {[1, 2, 3, 4, 5].map((i) => { const [x, y] = at(i * 180, R - 15); return <circle key={i} cx={x} cy={y} r="1.3" className="body-dial-hour" />; })}
          <g className="body-dial-arc">
            <path ref={fillRef} className="body-sleep-fill" d={arc(0, AXIS_SPAN)} pathLength={1}
              strokeDasharray={`${Math.max(1, b - a) / AXIS_SPAN} 2`} strokeDashoffset={-a / AXIS_SPAN} />
            <path className="body-sleep-hit" d={arc(a, Math.max(a + 1, b))} {...bind('all')} />
          </g>
          <line x1={at(goal, R - 11)[0]} y1={at(goal, R - 11)[1]} x2={at(goal, R + 11)[0]} y2={at(goal, R + 11)[1]} className="body-dial-goal" />
          <text x="42" y="188">{clock(fromAxis(0), h24)}</text><text x="158" y="188">{h24 ? clock(fromAxis(AXIS_SPAN), h24) : 'noon'}</text>
        </svg>
        <div className="body-dial-in">{children}</div>
        {handle('bed', a, value.bed, 'Bedtime')}
        {handle('wake', b, value.wake, 'Wake time')}
      </div>
      <span className="sr" id={`h${id}`}>Arrow keys move by 5 minutes. Hold Shift to move the whole night.</span>
      {off && <p className="tiny quiet">Part of this sleep falls outside the 6pm to noon dial. Exact times shows what is saved.</p>}
    </div>
  );
}

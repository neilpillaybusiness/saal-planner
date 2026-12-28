import { PulseIcon } from '@phosphor-icons/react';
import { useId, useMemo, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { short, today } from '@/lib/date';
import { href } from '@/lib/route';
import { isOn } from '@/lib/sections';
import { put, setSettings, useAll, useSettings } from '@/store/store';
import { AREAS, areaOf, type Area } from '@/store/schema';
import { Block } from '@/ui/kit';
import { clampScore, wheelNotes } from './goals.logic';

type Scores = Record<Area, number>;
const START = Object.fromEntries(AREAS.map((a) => [a.id, 5])) as Scores;
const R = 108; const STEP = 360 / AREAS.length; const W = 360; const H = 300;
/** The point `r` out along spoke `i`; the first spoke points straight up. */
const spoke = (i: number, r: number): [number, number] => { const t = ((i * STEP - 90) * Math.PI) / 180; return [Math.cos(t) * r, Math.sin(t) * r]; };
const poly = (r: (a: Area) => number) => AREAS.map((a, i) => spoke(i, r(a.id)).map((n) => n.toFixed(1)).join(',')).join(' ');
const shape = (s: Scores) => poly((a) => (s[a] / 10) * R);

function Web() {
  return <g className="goals-web">{[2.5, 5, 7.5, 10].map((n) => <polygon key={n} points={poly(() => (n / 10) * R)} />)}{AREAS.map((a, i) => { const [x, y] = spoke(i, R); return <line key={a.id} x2={x} y2={y} />; })}</g>;
}

/** A small still radar for an earlier reading. */
function Mini({ scores, label }: { scores: Scores; label: string }) {
  return <svg viewBox="-116 -116 232 232" role="img" aria-label={label}><g aria-hidden><Web /><polygon className="goals-shape-mini" points={shape(scores)} /></g></svg>;
}

export function Wheel() {
  const all = useAll('wheels'); const s = useSettings(); const readings = useMemo(() => [...all].sort((a, b) => (a.date < b.date ? -1 : 1)), [all]);
  const now = today(); const glow = useId();
  const current = readings.at(-1); const scores = current?.scores ?? START;
  const prev = readings.filter((w) => w.date < (current?.date ?? now)).at(-1);
  const dragging = useRef<number | null>(null);
  const set = (area: Area, n: number) => { if (clampScore(n) !== scores[area] || current?.date !== now) put('wheels', { id: now, date: now, scores: { ...scores, [area]: clampScore(n) } }); };

  const read = (e: PointerEvent<SVGSVGElement>) => new DOMPoint(e.clientX, e.clientY).matrixTransform(e.currentTarget.getScreenCTM()!.inverse());
  /** The score under the pointer, measured along the spoke being dragged. */
  const drag = (p: DOMPoint, i: number) => { const [ux, uy] = spoke(i, 1); set(AREAS[i].id, ((p.x * ux + p.y * uy) / R) * 10); };
  const down = (e: PointerEvent<SVGSVGElement>) => {
    const p = read(e); if (Math.hypot(p.x, p.y) > R + 22) return;
    const i = Math.round(((Math.atan2(p.y, p.x) * 180) / Math.PI + 450) / STEP) % AREAS.length;
    dragging.current = i; e.currentTarget.setPointerCapture(e.pointerId); drag(p, i);
  };
  const move = (e: PointerEvent<SVGSVGElement>) => { if (dragging.current !== null) drag(read(e), dragging.current); };
  const up = () => { dragging.current = null; };
  const keys = (e: KeyboardEvent, a: Area) => {
    const to = ({ ArrowUp: scores[a] + 1, ArrowRight: scores[a] + 1, ArrowDown: scores[a] - 1, ArrowLeft: scores[a] - 1, PageUp: scores[a] + 3, PageDown: scores[a] - 3, Home: 1, End: 10 } as Record<string, number>)[e.key];
    if (to === undefined) return;
    e.preventDefault(); e.stopPropagation(); set(a, to);
  };

  const { low, change } = wheelNotes(scores, prev?.scores, AREAS.map((a) => a.id));
  const sentence = current ? `Life wheel. ${AREAS.map((a) => `${a.name} ${scores[a.id]}`).join(', ')}, out of 10.` : 'Life wheel, not scored yet.';
  const said = (a: Area) => (current ? `${scores[a]} out of 10` : 'Not scored yet');
  const average = AREAS.reduce((n, a) => n + scores[a.id], 0) / AREAS.length;
  return (
    <div className="cols two goals-wheel" id="wheel">
      <Block title="Life wheel" aside={current ? `avg ${average.toFixed(1)}` : 'Not scored yet'}>
        <div className="goals-radar">
          <svg viewBox={`${-W / 2} ${-H / 2} ${W} ${H}`} role="group" aria-label={sentence} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <defs><radialGradient id={glow} gradientUnits="userSpaceOnUse" cx="0" cy="0" r={R}><stop offset="0" style={{ stopColor: 'var(--fill)', stopOpacity: 0.08 }} /><stop offset="1" style={{ stopColor: 'var(--fill)', stopOpacity: 0.5 }} /></radialGradient></defs>
            <g aria-hidden>
              <Web />
              <polygon className="goals-shape" points={shape(scores)} fill={`url(#${glow})`} />
              {prev && <polygon className="goals-ghost" points={shape(prev.scores)} />}
            </g>
            {AREAS.map((a, i) => { const [x, y] = spoke(i, (scores[a.id] / 10) * R); return (
              <g key={a.id} className="goals-handle" transform={`translate(${x},${y})`} role="slider" tabIndex={0} aria-label={`${a.name} score`} aria-valuemin={1} aria-valuemax={10} aria-valuenow={scores[a.id]} aria-valuetext={said(a.id)} onKeyDown={(e) => keys(e, a.id)}>
                <circle className="goals-hit" r={16} /><circle className="goals-dot" r={6} />
              </g>); })}
          </svg>
          <ul aria-hidden>{AREAS.map((a, i) => { const [x, y] = spoke(i, R + 16); const side = Math.abs(x) < 1 ? 'mid' : x > 0 ? 'right' : 'left'; return (
            <li key={a.id} className="fig" data-side={side} data-end={Math.abs(x) < 1 ? (y < 0 ? 'top' : 'bottom') : undefined} style={{ left: `${((x + W / 2) / W) * 100}%`, top: `${((y + H / 2) / H) * 100}%` }}>{a.name} <b>{current ? scores[a.id] : '-'}</b></li>); })}</ul>
        </div>
        {current ? <div className="goals-say">
          <p>Lowest right now: <strong>{areaOf(low).name}</strong>. Start there.{change && prev ? ` Biggest change since ${short(prev.date)}: ${areaOf(change.area).name}, ${change.by > 0 ? 'up' : 'down'} ${Math.abs(change.by)}.` : ''}</p>
          {isOn(s, 'plans') && <a className="btn" href={href('plans', 'goal')} onClick={() => setSettings({ focusArea: low })}>Find a goal for {areaOf(low).name}</a>}
        </div> : <p className="quiet goals-say">Score each area from 1 to 10, going on how the last few weeks have felt.</p>}
      </Block>

      <Block title="Rate each area, 1 to 10">
        <p className="quiet small goals-hint">Slide, or drag a point on the wheel.{prev ? ` The dashed shape is ${short(prev.date)}.` : ''}{current ? ` Last scored ${short(current.date)}.` : ''}</p>
        <ul className="goals-sliders">{AREAS.map((a) => <li key={a.id}>
          <label>{a.name}
            <input type="range" min={1} max={10} step={1} value={scores[a.id]} style={{ '--p': (scores[a.id] - 1) / 9 } as React.CSSProperties} onChange={(e) => set(a.id, e.target.valueAsNumber)} aria-valuetext={said(a.id)} />
            <b className="head num">{current ? scores[a.id] : '-'}</b></label>
        </li>)}</ul>
        {readings.length > 1 && <ul className="goals-history" aria-label="Earlier readings">{readings.slice(0, -1).slice(-6).map((w) => <li key={w.id}><Mini scores={w.scores} label={`${short(w.date)}: ${AREAS.map((a) => `${a.name} ${w.scores[a.id]}`).join(', ')}`} /><span className="tiny fig quiet">{short(w.date).replace(/^\w+ /, '')}</span></li>)}</ul>}
      </Block>
    </div>
  );
}

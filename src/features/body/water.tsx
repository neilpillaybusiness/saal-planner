import { MinusIcon } from '@phosphor-icons/react/dist/csr/Minus';
import { PlusIcon } from '@phosphor-icons/react/dist/csr/Plus';
import { useEffect, useId, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from 'react';
import { fillRef, still } from '@/ui/motion';
import type { ISO } from '@/lib/date';
import { setLog, useLog, useSettings } from '@/store/store';
import { Num } from '@/ui/kit';
import { glasses, glassML, ML_PER_FLOZ, toML, vol, volumeOf } from './units';
import './body.css';

const RIM = 10; const BASE = 150;
const GLASS = 'M6 6H106L94.5 141Q93.5 154 80 154H32Q18.500 154 17.500 141Z';
/** Two wavelengths either side of the glass, so it can slide by one without showing an end. */
const WAVE = 'M-112 0q28 -7 56 0t56 0t56 0t56 0t56 0t56 0V170H-112Z';

function Glass({ ml, onSet }: { ml: number; onSet: (ml: number) => void }) {
  const s = useSettings(); const target = s.targets.water; const imp = s.units === 'imperial';
  const id = useId().replace(/\W/g, ''); const svg = useRef<SVGSVGElement>(null);
  const [held, setHeld] = useState<number | null>(null); const [wave, setWave] = useState(0); const last = useRef(ml);
  useEffect(() => {
    if (last.current === ml) return;
    last.current = ml;
    if (still()) { setWave(0); return; }
    setWave((n) => n + 1);
    const t = setTimeout(() => setWave(0), 1800); return () => clearTimeout(t);
  }, [ml]);
  // A full glass is the target. Past it, the glass stays full and the number carries on.
  const max = held ?? Math.max(target, ml);
  const level = Math.min(1, ml / target); const y = BASE - level * (BASE - RIM - 8);
  const clampSet = (v: number) => onSet(Math.round(Math.min(max, Math.max(0, v))));
  const step = imp ? ML_PER_FLOZ : 50;
  const fromPointer = (e: PointerEvent, top: number) => {
    const box = svg.current!.getBoundingClientRect(); const vy = ((e.clientY - box.top) / box.height) * 160;
    const share = Math.min(1, Math.max(0, (BASE - vy) / (BASE - RIM - 8)));
    onSet(Math.round(Math.round((share * top) / step) * step));
  };
  const keys = (e: KeyboardEvent) => {
    const big = glassML(s.units);
    const next = ({ ArrowUp: ml + step, ArrowRight: ml + step, ArrowDown: ml - step, ArrowLeft: ml - step, PageUp: ml + big, PageDown: ml - big, Home: 0, End: target } as Record<string, number>)[e.key];
    if (next !== undefined) { e.preventDefault(); e.key === 'End' ? onSet(target) : e.key === 'ArrowUp' || e.key === 'ArrowRight' || e.key === 'PageUp' ? onSet(Math.round(next)) : clampSet(next); }
  };
  return (
    <svg ref={svg} className={`body-glass ${wave ? 'waving' : ''}`} data-dragging={held !== null ? '' : undefined} viewBox="0 0 112 160" role="slider" tabIndex={0} aria-label="Water level" aria-orientation="vertical"
      aria-valuemin={0} aria-valuemax={Math.round(Math.max(target, ml))} aria-valuenow={Math.round(ml)} aria-valuetext={`${vol(ml, s.units)} of ${vol(target, s.units)}`}
      onKeyDown={keys} onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); setHeld(max); fromPointer(e, max); }} onPointerMove={(e) => { if (held) fromPointer(e, held); }} onPointerUp={() => setHeld(null)} onPointerCancel={() => setHeld(null)}>
      <defs>
        <clipPath id={`c${id}`}><path d={GLASS} /></clipPath>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="body-stop-top" /><stop offset="1" className="body-stop-foot" /></linearGradient>
      </defs>
      <path d={GLASS} className="body-glass-in" />
      <g clipPath={`url(#c${id})`}>
        <g ref={fillRef} className="body-level" style={{ '--water-y': `${ml > 0 ? y : 172}px` } as CSSProperties}>
          <g key={wave} className="body-wave"><path d={WAVE} fill={`url(#g${id})`} /></g>
        </g>
      </g>
      <path d="M20 22 27 128" className="body-shine" />
      <path d={GLASS} className="body-glass-edge" />
    </svg>
  );
}

const CUSTOM = 'saal-body-cup';
const readCup = () => { const n = Number(localStorage.getItem(CUSTOM)); return n > 0 && n < 5000 ? n : 350; };

/** Glass, the count, and the quick add buttons. Shared by the Today widget and the Body page. */
export function WaterControls({ date, full }: { date: ISO; full?: boolean }) {
  const s = useSettings(); const u = s.units; const ml = useLog(date, 'water')?.ml ?? 0; const target = s.targets.water;
  const [cup, setCup] = useState(readCup);
  const set = (v: number) => setLog(date, 'water', { ml: Math.max(0, Math.round(v)) });
  const imp = u === 'imperial'; const one = glassML(u); const bottle = imp ? 16 * ML_PER_FLOZ : 500;
  const done = glasses(ml, u); const goal = Math.max(1, Math.ceil((target - 3) / one)); const segs = Math.min(goal, 16);
  return (
    <div className={`body-water ${full ? 'full' : ''}`}>
      <div className="body-water-top">
        <Glass ml={ml} onSet={set} />
        <p aria-hidden><span className="head num body-huge">{done}</span><span className="body-block quiet fig small">{done === 1 ? 'glass' : 'glasses'}</span></p>
      </div>
      <div className="body-water-rest">
      <div>
        <p className="fig">{done} of {goal} glasses</p>
        <p className="fig quiet small" aria-live="polite">{volumeOf(ml, target, u)}{ml >= target ? ', target reached' : ''}</p>
      </div>
      <div className="body-segs" aria-hidden>{Array.from({ length: segs }, (_, i) => <i key={i} className={i < Math.floor((done / goal) * segs) ? 'on' : ''} />)}</div>
      <div className="row wrap body-tight">
        <button type="button" className="btn icon" disabled={ml <= 0} onClick={() => set(ml - one)} aria-label={`Take off one glass, ${vol(one, u)}`}><MinusIcon weight="bold" /></button>
        <button type="button" className="btn icon main" onClick={() => set(ml + one)} aria-label={`Add one glass, ${vol(one, u)}`}><PlusIcon weight="bold" /></button>
        <button type="button" className="btn" onClick={() => set(ml + bottle)} aria-label={`Add bottle, ${vol(bottle, u)}`} title={vol(bottle, u)}><PlusIcon weight="bold" aria-hidden />Bottle</button>
        <button type="button" className="btn" onClick={() => set(ml + cup)} aria-label={`Add my cup, ${vol(cup, u)}`} title={vol(cup, u)}><PlusIcon weight="bold" aria-hidden />My cup</button>
      </div>
      {full && <label className="body-inline small wrap">My cup holds <Num className="body-short" value={imp ? Math.round(cup / ML_PER_FLOZ) : cup} min={1} onChange={(n) => { if (n && n > 0) { const v = Math.round(toML(n, u)); setCup(v); localStorage.setItem(CUSTOM, String(v)); } }} /> {imp ? 'fl oz' : 'ml'}</label>}
      {full && <p className="quiet small">One glass is {vol(one, u)}, a bottle {vol(bottle, u)}. Drag on the glass or use the arrow keys to set the level.</p>}
      </div>
    </div>
  );
}

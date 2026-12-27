import { useMemo, useRef, useState, type CSSProperties } from 'react';
import { add, dayOfYear, daysInMonth, daysInYear, make, mon3, month, short, today, year, type ISO } from '@/lib/date';
import { byDay, occurrences } from '@/lib/recur';
import { go } from '@/lib/route';
import { useAll } from '@/store/store';

/** The year as one lit strip: a capsule for each week, lived time glowing, taller where more is planned. Drag or arrow along it to open a day. */
export function YearStrip({ date }: { date: ISO }) {
  const now = today(); const y = year(date); const total = daysInYear(y); const events = useAll('events'); const [hover, setHover] = useState<number | null>(null); const ref = useRef<HTMLDivElement>(null);
  const busy = useMemo(() => { const a = make(y, 1, 1); const z = make(y, 12, 31); return byDay(occurrences(events.filter((e) => e.repeat?.freq !== 'day' && e.repeat?.freq !== 'week'), a, z), a, z); }, [events, y]);
  const done = year(now) > y ? total : year(now) < y ? 0 : dayOfYear(now) - 1; const iso = (i: number) => add(make(y, 1, 1), i);
  // One capsule per week: tall enough to read, and its height says how full the week is.
  const weeks = useMemo(() => Array.from({ length: Math.ceil(total / 7) }, (_, w) => { const n = Math.min(7, total - w * 7); let full = 0; for (let k = 0; k < n; k++) if (busy.has(iso(w * 7 + k))) full++; return { left: (w * 7 / total) * 100, width: (n / total) * 100, h: 34 + (full / 7) * 66, lit: Math.min(1, Math.max(0, (done - w * 7) / n)) }; }), [busy, done, total]); // eslint-disable-line
  const at = (x: number) => { const r = ref.current!.getBoundingClientRect(); return Math.min(total - 1, Math.max(0, Math.floor(((x - r.left) / r.width) * total))); };
  const open = (i: number) => go('today', iso(i)); const cur = dayOfYear(date) - 1; const pct = (i: number) => `${((i + 0.5) / total) * 100}%`;
  return (
    <div className="ys"><div className="ys-track" ref={ref} role="slider" tabIndex={0} aria-label={`Day of ${y}`} aria-valuemin={1} aria-valuemax={total} aria-valuenow={cur + 1} aria-valuetext={short(date)}
      onPointerMove={(e) => setHover(at(e.clientX))} onPointerLeave={() => setHover(null)} onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)} onPointerUp={(e) => { open(at(e.clientX)); if (e.pointerType !== 'mouse') setHover(null); }}
      onKeyDown={(e) => { const n = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 7, ArrowUp: -7, PageDown: 30, PageUp: -30 }[e.key]; if (n) { e.preventDefault(); open(Math.min(total - 1, Math.max(0, cur + n))); } else if (e.key === 'Home') go('today'); }}>
      {weeks.map((w, i) => <i key={i} className="ys-w" style={{ left: `${w.left}%`, width: `${w.width}%`, height: `${w.h}%`, '--lit': `${w.lit * 100}%` } as CSSProperties} />)}
      <i className="ys-now" style={{ left: pct(cur) }} />{hover !== null && <span className="ys-tip fig" style={{ left: `clamp(44px, ${pct(hover)}, calc(100% - 44px))` }}>{short(iso(hover))}</span>}</div>
      <div className="ys-months fig" aria-hidden>{Array.from({ length: 12 }, (_, m) => <span key={m} className={month(date) === m + 1 ? 'on' : ''} style={{ width: `${(daysInMonth(y, m + 1) / total) * 100}%` }}><b>{mon3(m + 1)}</b><i>{mon3(m + 1)[0]}</i></span>)}</div></div>
  );
}

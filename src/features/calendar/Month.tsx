import { PlusIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, useMemo } from 'react';
import { inYear, add, clock, day3, daysInMonth, diff, dow, dom, long, make, month, startOfWeek, today, year, type ISO } from '@/lib/date';
import { holidays } from '@/data/holidays';
import { byDay, type Occ } from '@/lib/recur';
import { useSettings } from '@/store/store';
import { fitLanes, rowSegs } from './layout';
import type { SlotOf } from './common';
import { PhaseStrip, usePhase } from './phase';

type Task = import('@/store/schema').Task;
interface Props { anchor: ISO; todos: Task[]; occ: Occ[]; slotOf: SlotOf; onDay: (d: ISO) => void; onEvent: (o: Occ) => void; onSpan: (from: ISO, to: ISO) => void }
const LANE = 21; const HEAD = 36;

/** First and last day the month sheet shows. */
export function monthBounds(anchor: ISO, weekStart: number) {
  const first = make(year(anchor), month(anchor), 1); const from = startOfWeek(first, weekStart);
  const weeks = Math.ceil((diff(first, from) + daysInMonth(year(anchor), month(anchor))) / 7);
  return { from, weeks, to: add(from, weeks * 7 - 1) };
}

export function Month({ anchor, todos, occ, slotOf, onDay, onEvent, onSpan }: Props) {
  const { weekStart, h24 } = useSettings(); const now = today(); const phase = usePhase(); const { holidays: hset } = useSettings(); const hols = useMemo(() => holidays(hset), [hset]);
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 1000, h: 600 });
  const [drag, setDrag] = useState<{ a: ISO; b: ISO }>();
  const [picked, setPicked] = useState<ISO>(anchor);
  useEffect(() => { setPicked(anchor); }, [anchor]);
  useEffect(() => { const ro = new ResizeObserver(([e]) => setBox({ w: e.contentRect.width, h: e.contentRect.height })); ro.observe(ref.current!); return () => ro.disconnect(); }, []);

  const { from, weeks, to } = monthBounds(anchor, weekStart);
  const small = box.w < 600;
  const max = small ? 2 : Math.max(2, Math.floor((box.h / weeks - HEAD - 2) / LANE));
  const items = occ.map((o) => ({ date: o.date, end: o.end, at: o.ev.start, o })).filter((i) => !small || i.end > i.date);
  const days = byDay(occ, from, to);
  const lo = drag && (drag.a < drag.b ? drag.a : drag.b); const hi = drag && (drag.a < drag.b ? drag.b : drag.a);

  const dayAt = (e: { clientX: number; clientY: number }) => document.elementsFromPoint(e.clientX, e.clientY).map((el) => (el as HTMLElement).dataset.day).find(Boolean);
  const down = (e: PointerEvent, d: ISO) => {
    if (small || e.button || e.pointerType === 'touch') return;
    e.preventDefault(); setDrag({ a: d, b: d });
    let b = d;
    const move = (m: globalThis.PointerEvent) => { const x = dayAt(m); if (x && x !== b) { b = x; setDrag({ a: d, b }); } };
    const stop = () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', stop); setDrag(undefined); };
    const up = () => { stop(); onSpan(d < b ? d : b, d < b ? b : d); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', stop);
  };
  // Touch: a tap on a wide screen creates; on a phone it picks the day. A scroll never fires click.
  const tap = (d: ISO, touch: boolean) => { if (small) setPicked(d); else if (touch) onSpan(d, d); };
  const arrows = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]; const d = (e.target as HTMLElement).dataset.num;
    if (!step || !d) return;
    const next = ref.current!.querySelector<HTMLElement>(`[data-num='${add(d, step)}']`); if (next) { e.preventDefault(); next.focus(); }
  };
  const list = days.get(picked) ?? [];

  return (
    <div className={`cal-month ${small ? 'small-grid' : ''}`}>
      <div className="cal-wdays" aria-hidden>{Array.from({ length: 7 }, (_, i) => { const d = (i + weekStart) % 7; return <span key={d} className={d === 0 || d === 6 ? 'end' : ''}>{small ? day3(d)[0] : day3(d)}</span>; })}</div>
      <div className="cal-weeks" ref={ref} onKeyDown={arrows}>
        {Array.from({ length: weeks }, (_, w) => {
          const row = add(from, w * 7); const { shown, more } = fitLanes(rowSegs(items, row, 7), 7, max);
          return (
            <div className="cal-week" key={row} style={{ gridTemplateRows: small ? `46px repeat(${max}, 7px) 1fr` : `${HEAD}px repeat(${max}, ${LANE}px) 1fr` }}>
              {Array.from({ length: 7 }, (_, i) => {
                const d = add(row, i); if (!inYear(d)) return <div key={d} className="cal-cell void" style={{ gridColumn: i + 1 }} aria-hidden />;
                const holiday = hols.get(d); const open = small ? 0 : todos.filter((t) => t.date === d && !t.done).length; const here = days.get(d) ?? []; const out = month(d) !== month(anchor);
                const sel = lo && d >= lo && d <= hi!;
                return (
                  <div key={d} data-day={d} style={{ gridColumn: i + 1 }} className={`cal-cell ${dow(d) === 0 || dow(d) === 6 ? 'end' : ''} ${out ? 'out' : ''} ${sel ? 'sel' : ''} ${small && d === picked ? 'picked' : ''}`}
                    onPointerDown={(e) => down(e, d)} onClick={(e) => tap(d, (e.nativeEvent as globalThis.PointerEvent).pointerType === 'touch')}>
                    <PhaseStrip p={phase(d)} />
                    <button type="button" data-num={d} className={`cal-num head num ${d === now ? 'today' : ''}`} aria-label={`${long(d)}, ${holiday ? `${holiday}, ` : ''}${here.length === 1 ? '1 event' : `${here.length} events`}`} aria-current={d === now ? 'date' : undefined}
                      aria-pressed={small ? d === picked : undefined} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); if (small) setPicked(d); else onDay(d); }}>{dom(d)}</button>
                    {holiday && (small ? <i className="cal-hol-dot" /> : <span className="cal-hol" title={holiday}>{holiday}</span>)}{open > 0 && <span className="cal-todo">{open} to do</span>}
                    {small && <span className="cal-dots" aria-hidden>{here.filter((o) => o.end === o.date).slice(0, 3).map((o) => <i key={o.key} className={`dot s${slotOf(o.ev)}`} />)}</span>}
                  </div>
                );
              })}
              {shown.map(({ item: { o }, col, span, lane, contL, contR }) => {
                const tape = o.end > o.date; const cls = `s${slotOf(o.ev)}`;
                const pos = { gridColumn: `${col + 1} / span ${span}`, gridRow: lane + 2 };
                if (small) return <i key={o.key} aria-hidden className={`cal-mini ${cls}`} style={pos} />;
                return (
                  <button type="button" key={o.key} style={pos} className={`${tape ? 'tape cal-strip' : 'cal-line'} ${cls} ${contL ? 'contl' : ''} ${contR ? 'contr' : ''}`} title={o.ev.title} onClick={() => onEvent(o)}>
                    {!tape && <i className={`dot ${cls}`} />}
                    {!tape && o.ev.start !== undefined && <span className="num cal-at">{clock(o.ev.start, h24)}</span>}
                    <span className="cal-title">{o.ev.title}</span>
                    <span className="sr">{tape ? `, ${long(o.date)} to ${long(o.end)}` : `, ${long(o.date)}`}</span>
                  </button>
                );
              })}
              {!small && more.map((n, i) => n > 0 && <button type="button" key={`more${i}`} className="cal-more" style={{ gridColumn: i + 1, gridRow: max + 1 }} onClick={() => onDay(add(row, i))}>+{n} more<span className="sr"> on {long(add(row, i))}</span></button>)}
            </div>
          );
        })}
      </div>
      {small && (
        <section className="block cal-picked" aria-live="polite">
          <header><h2>{long(picked)}{hols.has(picked) && <small className="quiet cal-pickhol">{hols.get(picked)}</small>}</h2><button type="button" className="link" onClick={() => onDay(picked)}>Open day</button></header>
          {list.length ? <ul className="lines">{list.map((o) => (
            <li key={o.key}><button type="button" className="cal-row" onClick={() => onEvent(o)}>
              <i className={`dot s${slotOf(o.ev)}`} /><span className="grow">{o.ev.title}</span><span className="quiet small num">{o.ev.start === undefined ? 'All day' : clock(o.ev.start, h24)}</span>
            </button></li>
          ))}</ul> : <p className="quiet">Nothing on this day.</p>}
          <button type="button" className="btn" onClick={() => onSpan(picked, picked)}><PlusIcon weight="bold" aria-hidden />Add event</button>
        </section>
      )}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { addMonths, phase, add, DAYS, daysInMonth, diff, dom, dow, isISO, long, make, mon3, MONTHS, month, short, today, year as yearOf, type ISO } from '@/lib/date';
import { holidays } from '@/data/holidays';
import { useMoney } from '@/lib/money';
import { href } from '@/lib/route';
import { isOn } from '@/lib/sections';
import { byDay, occurrences } from '@/lib/recur';
import type { Event } from '@/store/schema';
import { useAll, useSettings } from '@/store/store';
import { Seg } from '@/ui/kit';
import { lanes, lenses } from './yearlens';
import './year.css';

interface Props { year: number; hidden: Set<string>; onOpen: (iso: ISO) => void; onEvent: (e: Event, date: ISO) => void; onSpan: (from: ISO, to: ISO) => void }
const MAX_LANES = 3;
const LENS_SECTION: Record<string, string> = { mood: 'patterns', sleep: 'body', move: 'body', steps: 'body', water: 'body', read: 'library', spent: 'money', journal: 'journal' };

/**
 * The linear year. Every day of the year on one sheet, weekdays lined up so weekends form bands.
 * Wide: a month per row, 37 columns. Phone: the same sheet turned on its side, a month per column.
 */
export function Year({ year: y, hidden, onOpen, onEvent, onSpan }: Props) {
  const s = useSettings(); const money = useMoney(); const now = today(); const wrap = useRef<HTMLDivElement>(null);
  const events = useAll('events'); const cats = useAll('cats'); const logs = useAll('logs'); const habits = useAll('habits'); const checks = useAll('checks'); const workouts = useAll('workouts'); const tx = useAll('tx');
  const [tall, setTall] = useState(() => window.innerWidth < 760); const [lens, setLens] = useState('plans'); const [align, setAlign] = useState<'week' | 'date'>('week');
  const [drag, setDrag] = useState<{ a: ISO; b: ISO } | null>(null); const [focus, setFocus] = useState<ISO>(yearOf(now) === y ? now : make(y, 1, 1)); const [peek, setPeek] = useState<ISO | null>(null);
  useEffect(() => { const ro = new ResizeObserver(([e]) => setTall(e.contentRect.width < 760)); ro.observe(wrap.current!); return () => ro.disconnect(); }, []);
  useEffect(() => { if (yearOf(focus) !== y) setFocus(yearOf(now) === y ? now : make(y, 1, 1)); }, [y]); // eslint-disable-line

  const slotOf = useMemo(() => new Map(cats.map((c) => [c.id, c.slot])), [cats]);
  const occ = useMemo(() => occurrences(events.filter((e) => !hidden.has(e.cat) && e.repeat?.freq !== 'day' && e.repeat?.freq !== 'week'), make(y, 1, 1), make(y, 12, 31)), [events, hidden, y]);
  const singles = useMemo(() => byDay(occ.filter((o) => o.end === o.date), make(y, 1, 1), make(y, 12, 31)), [occ, y]);
  const all = useMemo(() => lenses({ logs, habits, checks, workouts, tx, water: s.targets.water, sleep: s.targets.sleep, steps: s.targets.steps, money }).filter((l) => isOn(s, l.id.startsWith('h:') ? 'habits' : LENS_SECTION[l.id] ?? 'calendar')), [s, logs, habits, checks, workouts, tx, s.targets, money]);
  const L = all.find((l) => l.id === lens);
  const offset = (m: number) => (align === 'week' ? (dow(make(y, m, 1)) - s.weekStart + 7) % 7 : 0); const cells = align === 'week' ? 37 : 31;
  const months = useMemo(() => Array.from({ length: 12 }, (_, i) => {
    const m = i + 1; const n = daysInMonth(y, m); const a = make(y, m, 1); const z = make(y, m, n);
    const spans = occ.filter((o) => o.end > o.date && o.date <= z && o.end >= a).map((o) => ({ o, from: Math.max(0, diff(o.date, a)), to: Math.min(n - 1, diff(o.end, a)) }));
    const ln = lanes(spans); return { m, n, a, spans: spans.map((x, k) => ({ ...x, lane: ln[k] })) };
  }), [occ, y]);

  const hols = useMemo(() => holidays(s.holidays), [s.holidays]);
  const at = (e: { clientX: number; clientY: number }) => { const d = (document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-d]') as HTMLElement | null)?.dataset.d; return isISO(d) ? d : null; };
  const lo = drag && (drag.a < drag.b ? drag.a : drag.b); const hi = drag && (drag.a < drag.b ? drag.b : drag.a);
  const move = (n: number) => { const d = add(focus, n); if (yearOf(d) !== y) return; setFocus(d); requestAnimationFrame(() => wrap.current?.querySelector<HTMLElement>(`[data-d='${d}']`)?.focus()); };
  const say = (d: ISO) => { const plans = (singles.get(d) ?? []).map((o) => o.ev.title).concat(months[month(d) - 1].spans.filter((x) => x.o.date <= d && x.o.end >= d).map((x) => x.o.ev.title)); return [long(d), hols.get(d), L?.day(d)?.say, ...plans].filter(Boolean).join(', '); };
  const shown = peek ?? focus; const usual = useMemo(() => occurrences(events.filter((e) => !hidden.has(e.cat) && (e.repeat?.freq === 'day' || e.repeat?.freq === 'week')), shown, shown).length, [events, hidden, shown]); const left = yearOf(now) === y ? diff(make(y, 12, 31), now) : null;
  const pos = (col: number, row: number, span = 1): CSSProperties => (tall ? { gridColumn: row, gridRow: `${col} / span ${span}` } : { gridColumn: `${col} / span ${span}`, gridRow: row });

  return (
    <div ref={wrap} className={`yr ${tall ? 'tall' : 'wide'}`}>
      <div className="yr-tools no-print">
        <label className="yr-lens"><span className="small">{tall ? 'Colour by' : 'Colour the year by'}</span>
          <select className="input" value={lens} onChange={(e) => setLens(e.target.value)}><option value="plans">Plans</option><optgroup label="What you tracked">{all.filter((l) => !l.id.startsWith('h:')).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>{habits.length > 0 && <optgroup label="Habits">{all.filter((l) => l.id.startsWith('h:')).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</optgroup>}</select></label>
        {!tall && <Seg label="Line up" value={align} onChange={setAlign} options={[{ v: 'week', label: 'Weekdays', title: 'Line up weekdays' }, { v: 'date', label: 'Dates', title: 'Line up dates' }]} />}
        {L && <div className={`yr-key s${L.slot}`}><span>{L.low}</span>{[0.2, 0.4, 0.6, 0.8, 1].map((t) => <i key={t} style={{ '--t': t } as CSSProperties} />)}<span>{L.high}</span></div>}
        {left !== null && !tall && <p className="yr-left num"><b className="head">{phase() === 'before' ? 365 : left}</b> {phase() === 'before' ? 'days ahead' : 'days left'}</p>}
      </div>
      <div className="yr-sheet" style={{ '--cells': cells } as CSSProperties} role="group" aria-label={`${y}, every day. Arrow keys move between days.`}
        onPointerDown={(e) => { if (e.pointerType === 'touch' || e.button) return; const d = at(e); if (d && !(e.target as HTMLElement).closest('.yr-tape')) setDrag({ a: d, b: d }); }}
        onPointerMove={(e) => { const d = at(e); if (e.pointerType !== 'touch') setPeek(d); if (drag && d && d !== drag.b) setDrag({ ...drag, b: d }); }}
        onPointerUp={() => { if (drag && drag.a !== drag.b) onSpan(lo!, hi!); setDrag(null); }} onPointerLeave={() => { setPeek(null); setDrag(null); }}
        onKeyDown={(e) => { const [day, wk] = tall ? ['ArrowDown', 'ArrowRight'] : ['ArrowRight', 'ArrowDown']; const [dayB, wkB] = tall ? ['ArrowUp', 'ArrowLeft'] : ['ArrowLeft', 'ArrowUp']; const n = { [day]: 1, [dayB]: -1, [wk]: diff(addMonths(focus, 1), focus), [wkB]: diff(addMonths(focus, -1), focus) }[e.key]; if (n) { e.preventDefault(); move(n); } }}>
        <div className="yr-corner num">{y}</div>
        {Array.from({ length: cells }, (_, i) => { const d = (i + s.weekStart) % 7; return <div key={i} aria-hidden className={`yr-wd ${align === 'week' && (d === 0 || d === 6) ? 'end' : ''}`} style={pos(i + 2, 1)}>{align === 'week' ? DAYS[d][0] : i + 1}</div>; })}
        {months.map(({ m, n, a, spans }) => { const off = offset(m); const more = spans.filter((x) => x.lane >= MAX_LANES).length; return [
          <a key={`m${m}`} href={href('calendar', 'month', a)} className={`yr-m head ${m === month(now) ? 'now' : ''}`} style={pos(1, m + 1)} title={s.months?.[String(m).padStart(2, '0')] || undefined}><span className="yr-ml" aria-hidden>{tall ? MONTHS[m - 1][0] : mon3(m)}</span><span className="sr">Open {MONTHS[m - 1]}</span></a>,
          !tall && <i key={`r${m}`} className="yr-line" aria-hidden style={{ gridColumn: '1 / -1', gridRow: m + 1 }} />,
          ...Array.from({ length: n }, (_, i) => { const d = add(a, i); const w = dow(d); const v = L?.day(d); const dots = L ? [] : singles.get(d) ?? [];
            return <button type="button" key={d} data-d={d} tabIndex={d === focus ? 0 : -1} aria-label={say(d)} aria-current={d === now ? 'date' : undefined}
              className={`yr-d ${w === 0 || w === 6 ? 'end' : ''} ${d < now ? 'past' : ''} ${d === now ? 'today' : ''} ${hols.has(d) ? 'hol' : ''} ${v ? `lit s${L!.slot}` : ''} ${lo && d >= lo && d <= hi! ? 'sel' : ''}`} style={{ ...pos(off + i + 2, m + 1), '--t': v?.t, '--lit-ink': v && v.t > 0.55 ? 'var(--on)' : 'var(--ink)' } as CSSProperties}
              onFocus={() => setFocus(d)} onClick={() => { if (!drag || drag.a === drag.b) onOpen(d); }}>
              <span className="num">{dom(d)}</span>{dots.length > 0 && <span className="yr-dots">{dots.slice(0, 3).map((o) => <i key={o.key} className={`dot s${slotOf.get(o.ev.cat) ?? 1}`} />)}</span>}</button>; }),
          ...(L ? [] : spans.filter((x) => x.lane < MAX_LANES).map((x) => <button type="button" key={`${x.o.key}-${m}`} data-d={x.o.date < a ? a : x.o.date} tabIndex={-1} className={`yr-tape s${slotOf.get(x.o.ev.cat) ?? 1} ${x.o.date < a ? 'from' : ''} ${x.o.end > add(a, n - 1) ? 'on' : ''}`} style={{ ...pos(off + x.from + 2, m + 1, x.to - x.from + 1), '--lane': x.lane } as CSSProperties} title={x.o.ev.title} aria-label={`${x.o.ev.title}, ${short(x.o.date)} to ${short(x.o.end)}`} onClick={() => onEvent(x.o.ev, x.o.date)}>{!tall && <span>{x.o.ev.title}</span>}</button>)),
          more > 0 && !L ? <span key={`more${m}`} className="sr">{more} more in {MONTHS[m - 1]}</span> : null,
        ]; })}
      </div>
      <p className="yr-peek" aria-live="off">{drag && lo !== hi ? <><b>{short(lo!)} to {short(hi!)}</b>, {diff(hi!, lo!) + 1} days. Let go to add a plan.</> : <><b>{short(shown)}</b>{say(shown).split(', ').slice(1).map((t, i) => <span key={i}>{t}</span>)}{usual > 0 && <span>{usual} from your usual week</span>}{say(shown).split(', ').length === 1 && !usual && <span className="quiet">{tall ? 'Tap a day to open it.' : 'Nothing marked. Drag across days to add a trip or a deadline.'}</span>}</>}</p>
    </div>
  );
}
export default Year;

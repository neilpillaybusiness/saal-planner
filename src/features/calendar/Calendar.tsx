import { CaretLeftIcon, CaretRightIcon, PlusIcon, PrinterIcon, SlidersHorizontalIcon } from '@phosphor-icons/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { swap } from '@/ui/motion';
import { phase, add, addMonths, clampDay, inYear, isISO, long, make, MONTHS, month, range, short, startOfWeek, today, year, type ISO } from '@/lib/date';
import { occurrences, type Occ } from '@/lib/recur';
import { go, goNow, useRoute } from '@/lib/route';
import type { Event } from '@/store/schema';
import { setSettings, useAll, useSettings } from '@/store/store';
import { Seg } from '@/ui/kit';
import { Agenda } from './Agenda';
import { CalendarsSheet } from './CalendarsSheet';
import { slotFinder, sortCats, spanTitle } from './common';
import { EventSheet } from './EventSheet';
import { Month, monthBounds } from './Month';
import { MonthFocus } from './MonthFocus';
import { TimeGrid } from './TimeGrid';
import Year from './Year';
import './calendar.css';

const VIEWS = [{ v: 'year', label: 'Year' }, { v: 'month', label: 'Month' }, { v: 'week', label: 'Week' }, { v: 'three', label: '3 days' }, { v: 'day', label: 'Day' }, { v: 'list', label: 'List' }] as const;
type View = (typeof VIEWS)[number]['v'];
const isView = (v: unknown): v is View => VIEWS.some((x) => x.v === v);
const HIDDEN = 'saal-cal-hidden';
const readHidden = (): Set<string> => {
  try { const v: unknown = JSON.parse(localStorage.getItem(HIDDEN) ?? '[]'); return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []); }
  catch { return new Set(); }
};

export default function Calendar() {
  const route = useRoute(); const s = useSettings();
  const view: View = isView(route[1]) ? route[1] : isView(s.calView) ? s.calView : 'year';
  const iso: ISO = isISO(route[2]) ? clampDay(route[2]) : today();
  useEffect(() => { if (s.calView !== view) setSettings({ calView: view }); }, [view]); // eslint-disable-line react-hooks/exhaustive-deps

  const events = useAll('events'); const cats = sortCats(useAll('cats')); const tasks = useAll('tasks');
  const [hidden, setHidden] = useState(readHidden);
  const [sheet, setSheet] = useState<{ initial: Partial<Event>; occDate?: ISO }>();
  const [menu, setMenu] = useState(false);
  const toggle = (id: string) => {
    const next = new Set(hidden); if (!next.delete(id)) next.add(id);
    setHidden(next); localStorage.setItem(HIDDEN, JSON.stringify([...next]));
  };
  const visible = useMemo(() => events.filter((e) => !hidden.has(e.cat)), [events, hidden]);
  const slotOf = useMemo(() => slotFinder(cats), [cats]);

  const days = (view === 'week' ? range(startOfWeek(iso, s.weekStart), 7) : view === 'three' ? range(iso, 3) : view === 'day' ? [iso] : []).filter(inYear);
  const month_ = view === 'month' ? monthBounds(iso, s.weekStart) : undefined;
  const occ = useMemo(() => {
    const from = month_?.from ?? days[0]; const to = month_?.to ?? days[days.length - 1];
    // one day earlier too, so the second half of an overnight event shows
    return from ? occurrences(visible, add(from, -1), to) : [];
  }, [visible, view, iso, s.weekStart]); // eslint-disable-line react-hooks/exhaustive-deps

  // A transition's update callback may not have run when the next press
  // arrives. Advance from the requested destination, not a stale render.
  const cursor = useRef({ view, iso });
  useLayoutEffect(() => { cursor.current = { view, iso }; }, [view, iso]);

  const show = (v: View, d: ISO = cursor.current.iso) => {
    const from = cursor.current;
    const changedView = v !== from.view;
    const kind = changedView ? 'fade' : d > from.iso ? 'next' : 'back';
    const instant = document.documentElement.hasAttribute('data-vt') || (!changedView && d === from.iso);
    swap(() => goNow('calendar', v, d), { kind, instant });
    cursor.current = { view: v, iso: d };
  };
  const next = (n: 1 | -1, at: ISO = iso, mode: View = view): ISO => (
    mode === 'month' ? addMonths(make(year(at), month(at), 1), n)
      : mode === 'list' ? clampDay(add(at, 60 * n))
      : mode === 'week' ? add(startOfWeek(at, s.weekStart), n > 0 ? 7 : -1)
      : add(at, n * (mode === 'three' ? 3 : 1))
  );
  const can = (n: 1 | -1) => view !== 'year' && inYear(next(n)) && next(n) !== iso;
  const step = (n: 1 | -1) => {
    const current = cursor.current;
    const destination = next(n, current.iso, current.view);
    if (current.view !== 'year' && inYear(destination) && destination !== current.iso) {
      show(current.view, destination);
    }
  };
  const title = view === 'year' ? String(year(iso)) : view === 'month' ? MONTHS[month(iso) - 1] : view === 'day' ? long(iso) : view === 'list' ? `From ${short(iso)}` : spanTitle(days[0], days[days.length - 1]);
  const unit = { year: 'year', month: 'month', week: 'week', three: '3 days', day: 'day', list: '60 days' }[view];
  const open = (o: Occ) => setSheet({ initial: o.ev, occDate: o.date });
  const create = (initial: Partial<Event>) => setSheet({ initial });
  const openDay = (d: ISO) => show('day', d);
  const span = (from: ISO, to: ISO) => create({ date: from, endDate: to > from ? to : undefined });

  return (
    <div className={`page cal-page v-${view}`}>
      <div className="cal-head">
        <h1>{title}</h1>
        {view !== 'year' && <div className="cal-nav no-print">
          <button type="button" className="btn icon" aria-label={`Previous ${unit}`} disabled={!can(-1)} onClick={() => step(-1)}><CaretLeftIcon weight="bold" /></button>
          <button type="button" className="btn" onClick={() => show(cursor.current.view, today())}>{phase() === 'before' ? '1 Jan' : 'Today'}</button>
          <button type="button" className="btn icon" aria-label={`Next ${unit}`} disabled={!can(1)} onClick={() => step(1)}><CaretRightIcon weight="bold" /></button>
        </div>}
        {view === 'month' && <MonthFocus key={month(iso)} m={month(iso)} />}
        <div className="cal-views no-print"><Seg label="View" value={view} onChange={(v) => show(v)} options={VIEWS.map((x) => ({ ...x }))} /></div>
        <button type="button" className="btn main cal-new no-print" onClick={() => create({ date: days.length && !days.includes(today()) ? days[0] : view === 'day' || view === 'list' ? iso : today() })}><PlusIcon weight="bold" aria-hidden />Add event</button>
      </div>
      <div className="cal-filters no-print">
        <div className="cal-chips scroll-x" role="group" aria-label="Show categories">
          {cats.map((c) => <button type="button" key={c.id} className={`chip cal-filter s${c.slot}`} aria-pressed={!hidden.has(c.id)} onClick={() => toggle(c.id)}><i className={`dot s${c.slot}`} />{c.name}</button>)}
        </div>
        <button type="button" className="btn bare cal-print" onClick={() => window.print()}><PrinterIcon weight="bold" aria-hidden />Print</button>
        <button type="button" className="btn bare" onClick={() => setMenu(true)}><SlidersHorizontalIcon weight="bold" aria-hidden />Calendars</button>
      </div>

      {view === 'year' && <Year year={year(iso)} hidden={hidden} onOpen={openDay} onEvent={(e, d) => setSheet({ initial: e, occDate: d })} onSpan={span} />}
      {view === 'month' && <Month anchor={iso} todos={tasks} occ={occ.filter((o) => o.end >= month_!.from)} slotOf={slotOf} onDay={openDay} onEvent={open} onSpan={span} />}
      {days.length > 0 && <TimeGrid days={days} occ={occ.filter((o) => o.end >= days[0])} tasks={tasks} slotOf={slotOf} onDay={openDay} onEvent={open} onNew={create} />}
      {view === 'list' && <Agenda key={iso} from={iso} events={visible} tasks={tasks} slotOf={slotOf} onDay={openDay} onEvent={open} onNew={create} />}

      {sheet && <EventSheet initial={sheet.initial} occDate={sheet.occDate} onClose={() => setSheet(undefined)} />}
      {menu && <CalendarsSheet onClose={() => setMenu(false)} />}
    </div>
  );
}

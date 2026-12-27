import { ArrowDownIcon, ArrowUpIcon, CalendarBlankIcon, CaretLeftIcon, CaretRightIcon, PlusIcon } from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { add, FIRST, inYear, addMonths, daysInMonth, make, month, MONTHS, range, short, today, year } from '@/lib/date';
import { patch, put, useAll } from '@/store/store';
import { AREAS, areaOf, type Area, type Habit } from '@/store/schema';
import { Block, PageHead, Ring, Seg } from '@/ui/kit';
import { Board } from './Board';
import { HabitSheet } from './HabitSheet';
import { checkMap, isWeekly, lastDue, moved, recentRun, sortHabits, type Checks, type State } from './habits.logic';
import { STARTERS } from './starters';
import './habits.css';

function useNarrow() {
  const ref = useRef<HTMLDivElement>(null); const [narrow, setNarrow] = useState(() => window.innerWidth < 1280);
  useEffect(() => { const el = ref.current; if (!el) return; const o = new ResizeObserver(([e]) => setNarrow(e.contentRect.width < 1180)); o.observe(el); return () => o.disconnect(); }, []);
  return [ref, narrow] as const;
}

export default function Habits() {
  const all = useAll('habits'); const list = useAll('checks'); const checks = useMemo(() => checkMap(list), [list]);
  const now = today();
  const [first, setFirst] = useState(() => make(year(now), month(now), 1));
  const [edit, setEdit] = useState<Habit | 'new'>();
  const [brush, setBrush] = useState<State>('done');
  const [ref, narrow] = useNarrow();
  const active = sortHabits(all.filter((h) => !h.archived)); const archived = sortHabits(all.filter((h) => h.archived));
  const current = first === make(year(now), month(now), 1);
  const last = add(first, daysInMonth(year(first), month(first)) - 1);
  // Where a whole month cannot fit, the board holds six weeks ending at the newest day, so swiping back runs into earlier weeks.
  const dates = narrow ? range(add(current ? now : last, -41), 42).filter(inYear) : range(first, daysInMonth(year(first), month(first)));
  const move = (id: string, by: number) => moved(active, id, by).forEach((h, i) => h.order !== i && patch('habits', h.id, { order: i }));
  return (
    <div className="page habits-page" ref={ref}>
      <PageHead title="Habits" sub={active.length ? 'One tick for each day you do it.' : undefined}>
        <button type="button" className="btn main" onClick={() => setEdit('new')}><PlusIcon weight="bold" aria-hidden />Add habit</button>
      </PageHead>
      {!active.length ? <Starters /> : <>
        <Block title={MONTHS[month(first) - 1]} className="habits-monthcard" aside={<span className="row" role="group" aria-label="Month">
          <button type="button" className="btn icon" aria-label="Previous month" disabled={first <= FIRST} onClick={() => setFirst(addMonths(first, -1))}><CaretLeftIcon weight="bold" /></button>
          <button type="button" className="btn icon" aria-label="Next month" disabled={current} onClick={() => setFirst(addMonths(first, 1))}><CaretRightIcon weight="bold" /></button>
        </span>}>
          <div className="row wrap habits-brush"><span className="small quiet">Tapping a day puts on</span><Seg label="Sticker to put on" value={brush} onChange={setBrush} options={[{ v: 'done', label: 'Done' }, { v: 'tiny', label: 'Tiny' }, { v: 'skip', label: 'Skip' }]} /></div>
          <Board habits={active} dates={dates} checks={checks} now={now} brush={brush} onEdit={setEdit} />
        </Block>
        <Block title="How it is going" aside="Skips left out">
          <ul className="habits-rates">{active.map((h, i) => <li key={h.id}>
            <RateRing h={h} checks={checks} now={now} />
            <button type="button" className="habits-fact" onClick={() => setEdit(h)}><span className="habits-name">{h.name}</span><Facts h={h} checks={checks} now={now} /></button>
            <span className="habits-order">
              <button type="button" className="btn icon bare" aria-label={`Move ${h.name} up`} disabled={!i} onClick={() => move(h.id, -1)}><ArrowUpIcon weight="bold" /></button>
              <button type="button" className="btn icon bare" aria-label={`Move ${h.name} down`} disabled={i === active.length - 1} onClick={() => move(h.id, 1)}><ArrowDownIcon weight="bold" /></button>
            </span>
          </li>)}</ul>
        </Block>
      </>}
      {!!archived.length && <details className="block habits-archived"><summary>Archived ({archived.length})</summary><ul className="lines">{archived.map((h) => <li key={h.id}><span className="grow">{h.name}</span><button type="button" className="btn" onClick={() => setEdit(h)}>Edit</button></li>)}</ul></details>}
      {edit && <HabitSheet habit={edit === 'new' ? undefined : edit} count={active.length} onClose={() => setEdit(undefined)} />}
    </div>
  );
}

function RateRing({ h, checks, now }: { h: Habit; checks: Checks; now: string }) {
  const r = lastDue(h, checks, now); const share = r.due ? r.done / r.due : 0;
  return <span className="habits-ring"><Ring value={share} size={58} width={6} label={r.due ? `${Math.round(share * 100)} percent over 28 days` : 'No due days yet'}><b className="fig">{r.due ? `${Math.round(share * 100)}%` : 'new'}</b></Ring></span>;
}

function Facts({ h, checks, now }: { h: Habit; checks: Checks; now: string }) {
  const r = lastDue(h, checks, now); const run = recentRun(h, checks, now);
  return <small className="quiet num">
    {!r.due ? 'Just started.' : isWeekly(h) ? `${r.done} of ${r.due} times in the last 4 weeks.` : `${r.done} of the last ${r.due} due ${r.due === 1 ? 'day' : 'days'}.`}
    {run.length > 1 && run.end && ` Latest run: ${run.length} ${run.unit}s, up to ${short(run.end)}.`}
  </small>;
}

function Starters() {
  const [area, setArea] = useState<Area>('body');
  return (
    <Block title="Start with one">
      <p className="quiet habits-lead">Pick something small enough to do on a bad day. You can change the wording later.</p>
      <div className="row wrap" role="group" aria-label="Area">{AREAS.map((a) => <button type="button" key={a.id} className="chip" aria-pressed={area === a.id} onClick={() => setArea(a.id)}>{a.name}</button>)}</div>
      <ul className="lines habits-starters">{STARTERS[area].map(([name, tiny]) => <li key={name}><span className="grow"><span className="habits-name">{name}</span><small className="quiet">Tiny: {tiny}</small></span><button type="button" className="btn" aria-label={`Add ${name}`} onClick={() => put('habits', { name, tiny, days: [], area, slot: areaOf(area).slot, since: today(), order: Date.now() })}>Add</button></li>)}</ul>
    </Block>
  );
}

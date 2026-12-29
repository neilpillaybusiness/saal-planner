import { CaretLeftIcon, CaretRightIcon, LightningIcon, SlidersHorizontalIcon } from '@phosphor-icons/react';
import { Fragment, lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode, type SyntheticEvent } from 'react';
import { enter, still } from '@/ui/motion';
import { add, clampDay, day3, DAYS, daysToGo, FIRST, inYear, LAST, phase, dayOfYear, daysInYear, dom, dow, isISO, mon3, MONTHS, month, nowMin, relative, startOfWeek, today, year, type ISO } from '@/lib/date';
import { byDay, occurrences } from '@/lib/recur';
import { go, href, useRoute } from '@/lib/route';
import { cardOn, isOn } from '@/lib/sections';
import { volumeOf } from '../body/units';
import type { Event } from '@/store/schema';
import { act, getAll, patch, setLog, setSettings, TODAY_BLOCKS, useAll, useLog, useSettings } from '@/store/store';
import { Block, Ring, Sheet } from '@/ui/kit';
import { CycleWidget, FoodWidget, MoveWidget, SleepWidget, WaterWidget } from '../body/widgets';
import { YearStrip } from '../calendar/Ruler';
import { isDue } from '../habits/habits.logic';
import { HabitsWidget } from '../habits/widgets';
import { MoodWidget, NoteWidget, ReadWidget, ReflectWidget, SitWidget } from '../mind/widgets';
import { MoneyWidget } from '../money/widgets';
import { DayBox } from '../day/DayBox';
import { AheadWidget } from './Ahead';
import { MonthFocus } from '../calendar/MonthFocus';
import { lighten, whatsNext } from './brain';
import { PlanWidget } from './DayPlan';
import { TasksWidget } from './Tasks';
import './today.css';

const EventSheet = lazy(() => import('../calendar/EventSheet').then((m) => ({ default: m.EventSheet })));
type BlockId = (typeof TODAY_BLOCKS)[number];
/** Cards that record a day. Until 1 January there is nothing to record, so they wait. */
const LOGS = ['habits', 'water', 'sleep', 'mood', 'food', 'move', 'read', 'sit', 'money', 'cycle', 'notes'];
const NAMES: Record<BlockId, string> = { plan: 'Today’s plan', tasks: 'To do', habits: 'Habits', water: 'Water', sleep: 'Sleep', mood: 'Mood and energy', food: 'Food', move: 'Movement', read: 'Reading', sit: 'Meditation', money: 'Money', cycle: 'Cycle', notes: 'Reflection and notes', ahead: 'Dates ahead' };
const HEIGHT: Record<BlockId, number> = { plan: 8.5, tasks: 9, habits: 8, water: 6.7, sleep: 9.4, mood: 5.8, food: 7, move: 6.2, read: 6.3, sit: 4.7, money: 7, cycle: 5.5, notes: 7, ahead: 6 };
const wide = window.matchMedia('(min-width: 1130px)'); const mid = window.matchMedia('(min-width: 740px)');
const useColumns = () => useSyncExternalStore((f) => { wide.addEventListener('change', f); mid.addEventListener('change', f); return () => { wide.removeEventListener('change', f); mid.removeEventListener('change', f); }; }, () => (wide.matches ? 3 : mid.matches ? 2 : 1));
const TONES = ['fill', 'fill-2', 'fill-3'] as const;

const completedDays = new Set<ISO>();

/** A persisted receipt prevents an undo, reload or return visit from
 * replaying the gesture. The in-memory guard also works without storage. */
function claimCompletion(date: ISO) {
  if (completedDays.has(date)) return false;
  completedDays.add(date);
  const key = `saal-motion-complete:${date}`;
  try {
    if (localStorage.getItem(key)) return false;
    localStorage.setItem(key, '1');
  } catch { /* The in-memory receipt still counts. */ }
  return true;
}

type HeroValue = { id: string; v: number; of: number };
type FinishAction = {
  date: ISO;
  rings: HeroValue[];
  tasks: string[];
  habits: string[];
};

export default function Today() {
  const route = useRoute(); const date = clampDay(route.find(isISO) ?? today()); const when = phase(); const isToday = date === today() && when !== 'before'; const s = useSettings(); const [edit, setEdit] = useState<{ e: Partial<Event>; d: ISO } | null>(null); const [arrange, setArrange] = useState(false); const [ask, setAsk] = useState(0);
  const sample = localStorage.getItem('saal-sample') !== null;
  const [, tick] = useState(0); useEffect(() => { const i = setInterval(() => tick((n) => n + 1), 60_000); return () => clearInterval(i); }, []); useEffect(() => setAsk(0), [date]);
  const events = useAll('events'); const tasks = useAll('tasks'); const habits = useAll('habits'); const checks = useAll('checks'); const workouts = useAll('workouts'); const water = useLog(date, 'water'); const light = useLog(date, 'light');
  const occ = useMemo(() => byDay(occurrences(events, date, date), date, date).get(date) ?? [], [events, date]);
  const due = habits.filter((h) => !h.archived && isDue(h, date)); const ticks = new Map(checks.filter((c) => c.date === date).map((c) => [c.habitId, c.state])); const doneH = due.filter((h) => ticks.get(h.id) === 'done' || ticks.get(h.id) === 'tiny').length;
  const mine = tasks.filter((t) => t.date === date || (isToday && !t.done && t.date && t.date < date)); const doneT = mine.filter((t) => t.done).length; const moved = workouts.filter((w) => w.date === date).reduce((a, w) => a + w.mins, 0);
  const on = s.today.filter((b): b is BlockId => b in NAMES && cardOn(s, b)); const waiting = when === 'before' ? on.filter((b) => LOGS.includes(b)) : []; const cardsOn = on.filter((b) => !waiting.includes(b));
  const rings = [
    { id: 'tasks', label: 'To do', v: doneT, of: mine.length, show: `${doneT} of ${mine.length} done` }, { id: 'habits', label: 'Habits', v: doneH, of: due.length, show: `${doneH} of ${due.length} done` },
    { id: 'water', label: 'Water', v: water?.ml ?? 0, of: s.targets.water, show: volumeOf(water?.ml ?? 0, s.targets.water, s.units) }, { id: 'move', label: 'Moved', v: moved, of: 30, show: moved ? `${moved} min` : 'not yet' },
  ].filter((c) => on.includes(c.id as BlockId) && c.of > 0).slice(0, 3); const whole = rings.length ? Math.round((rings.reduce((a, c) => a + Math.min(1, c.v / c.of), 0) / rings.length) * 100) : 0;
  const finishMark = useRef<HTMLSpanElement>(null);
  const action = useRef<FinishAction | null>(null);

  // Only a local interaction on Today can arm the gesture. Bubble handlers
  // run after the control's own synchronous store write, before React commits
  // the batched render. Never keep an intent alive across an async operation.
  const noteAction = (event: SyntheticEvent<HTMLDivElement>) => {
    if (!isToday || date !== today() || !rings.some((r) => r.v < r.of)) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    if (target.closest('.td-hero, .td-foot, .td-sample, [data-ghost]')) return;
    if (event.type === 'pointermove' && !target.closest('.body-glass')) return;
    if (event.type === 'keydown' && !target.closest('.body-glass')) return;
    const intent: FinishAction = {
      date,
      rings: rings.map(({ id, v, of }) => ({ id, v, of })),
      tasks: mine.filter((t) => !t.done).map((t) => t.id),
      habits: due.filter((h) => ticks.get(h.id) !== 'done' && ticks.get(h.id) !== 'tiny').map((h) => h.id),
    };
    action.current = intent;
    queueMicrotask(() => { if (action.current === intent) action.current = null; });
  };

  useLayoutEffect(() => {
    const intent = action.current;
    action.current = null;
    if (!intent || !isToday || intent.date !== date || date !== today()) return;
    if (!rings.length || !rings.every((r) => r.v >= r.of)) return;
    const unfinished = intent.rings.filter((r) => r.v < r.of);
    if (!unfinished.length) return;

    // Closing a real task or habit is different from removing it, moving
    // it, reducing a target or hiding a card. Never use the rounded percent.
    const genuinelyFinished = unfinished.every((old) => {
      const current = rings.find((r) => r.id === old.id);
      if (old.id === 'tasks') {
        return intent.tasks.length > 0 && intent.tasks.every((id) => tasks.some((t) => t.id === id && !!t.done));
      }
      if (old.id === 'habits') {
        return !!current && intent.habits.length > 0 && intent.habits.every((id) => {
          const state = ticks.get(id);
          return state === 'done' || state === 'tiny';
        });
      }
      return !!current && current.of === old.of && current.v > old.v && current.v >= old.of;
    });
    if (!genuinelyFinished || !finishMark.current || !claimCompletion(date) || still()) return;
    enter(finishMark.current, [
      { opacity: 0, scale: .9 },
      { opacity: .8, scale: 1, offset: .48 },
      { opacity: .8, scale: 1, offset: .72 },
      { opacity: 0, scale: 1 },
    ], 420);
  });

  const lighter = () => {
    const load = (d: ISO) => occurrences(getAll('events'), d, d).length + getAll('tasks').filter((t) => t.date === d && !t.done).length; const r = lighten(getAll('tasks'), date, load);
    act(r.move.length ? `Kept ${r.keep.length}, moved ${r.move.length} to quieter days` : 'Today is already light. Habits now count in their tiny version', () => { r.move.forEach((m) => patch('tasks', m.task.id, { date: m.to, at: undefined })); setLog(date, 'light', { on: 1, moved: r.move.map((m) => m.task.id) }); });
  };
  const h = Math.floor(nowMin() / 60); const hello = when === 'before' && date === FIRST ? `Your year starts here${s.name ? `, ${s.name}` : ''}.` : isToday ? `${h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening'}${s.name ? `, ${s.name}` : ''}.` : `${relative(date)}.`; const day = dayOfYear(date); const all = daysInYear(year(date));
  const make: Record<BlockId, () => ReactNode> = {
    plan: () => <PlanWidget date={date} occ={occ} ask={ask} onEvent={(e, d) => setEdit({ e, d })} />, tasks: () => <TasksWidget date={date} />, habits: () => <HabitsWidget date={date} />, water: () => <WaterWidget date={date} />, sleep: () => <SleepWidget date={date} />, mood: () => <MoodWidget date={date} />,
    food: () => <FoodWidget date={date} />, move: () => <MoveWidget date={date} />, read: () => <ReadWidget date={date} />, sit: () => <SitWidget date={date} />, money: () => <MoneyWidget date={date} />, cycle: () => <CycleWidget date={date} />, ahead: () => <AheadWidget date={date} />, notes: () => <><ReflectWidget date={date} /><NoteWidget date={date} /></>,
  };
  const top = (['tasks', when === 'before' ? 'ahead' : 'habits'] as BlockId[]).filter((b) => cardsOn.includes(b)); const rest = cardsOn.filter((b) => !top.includes(b));
  // Cards fall into the shortest column, so there are no holes and their own order still leads.
  type Card = BlockId | 'sofar' | 'wait'; const most = useColumns(); const base: Card[] = rings.length > 1 && when !== 'before' ? [...rest.slice(0, 1), 'sofar', ...rest.slice(1)] : rest; const cards: Card[] = waiting.length ? [...base, 'wait'] : base; const n = Math.max(1, Math.min(most, cards.length)); const cols: Card[][] = Array.from({ length: n }, () => []); const tall = cols.map(() => 0);
  for (const c of cards) { const i = tall.indexOf(Math.min(...tall)); cols[i].push(c); tall[i] += c === 'sofar' || c === 'wait' ? 5 : HEIGHT[c]; }
  return (
    <div className="page today" onClick={noteAction} onChange={noteAction} onSubmit={noteAction}
      onKeyDown={noteAction} onPointerDown={noteAction} onPointerMove={noteAction}>
      {sample && <p className="td-sample"><span className="grow">This is a sample year. Nothing here is yours yet.</span><button type="button" className="btn main" onClick={() => go('welcome')}>Set up mine</button></p>}
      <DayBox date={date} />
      <div className={`td-grid top${top.length} ${when === 'before' ? 'early' : ''}`}>
        <section className="block lit td-hero" aria-label="Today">
          <div className="td-date"><div><p className="fig quiet">{DAYS[dow(date)]}</p><h1 className="td-big num">{mon3(month(date))} <b>{dom(date)}</b><span className="sr"> {MONTHS[month(date) - 1]} {year(date)}</span></h1></div>
            {when === 'before' && date === FIRST ? <div className="td-togo"><b className="head num">{daysToGo()}</b><span className="quiet small">{daysToGo() === 1 ? 'day to go' : 'days to go'}</span></div> : rings.length > 0 && <Ring value={whole / 100} size={156} width={9} label={`${whole} percent of today done`}><b className="head num td-pc">{whole}<small>%</small><span className="td-finish" ref={finishMark} aria-hidden="true" /></b><span className="quiet tiny">{isToday ? 'done today' : 'done'}</span></Ring>}</div>
          <div className="td-say"><h2>{hello}</h2><p className="quiet">{when === 'before' && date === FIRST ? s.setup ? 'Setup is done. Look over your goals and first week, add the dates you know, and come back on 1 January.' : 'This is the first page. Add your goals and the dates you know now, and start ticking things off on 1 January.' : when === 'after' && isToday ? 'The year is over. Everything you wrote is here to look back on.' : isToday ? whatsNext({ occ, tasks, now: nowMin(), day: date, h24: s.h24 }).text : occ.length || mine.length ? `${occ.length} planned, ${mine.length} to do.` : 'Nothing planned.'}</p></div>
          <div className="row wrap td-help">{isToday ? <><button type="button" className="btn main" onClick={() => { setAsk(ask + 1); document.querySelector('.b-plan')?.firstElementChild?.scrollIntoView({ block: 'center', behavior: 'smooth' }); }}><LightningIcon weight="fill" aria-hidden />Plan my day</button><button type="button" className="btn" disabled={!!light} onClick={lighter}>{light ? 'A light day' : 'Make today lighter'}</button></> : when !== 'before' ? <button type="button" className="btn main" onClick={() => go('today')}>Back to today</button> : date !== FIRST ? <button type="button" className="btn" onClick={() => go('today', FIRST)}>Back to 1 January</button> : <>{isOn(s, 'goals') && <button type="button" className="btn main" onClick={() => go('goals')}>Look at my goals</button>}<button type="button" className="btn" onClick={() => go('calendar', 'year')}>See the whole year</button></>}</div>
          <MonthFocus key={month(date)} m={month(date)} label />
          <Week date={date} />
          <div className="td-year"><div className="row fig small quiet"><button type="button" className="btn icon" aria-label="Day before" disabled={date <= FIRST} onClick={() => go('today', add(date, -1))}><CaretLeftIcon size={17} weight="bold" /></button><span className="grow">Day {day} of {all}</span><a href={href('calendar', 'year')}>{when === 'before' ? 'See the year' : `${all - day} left`}</a><button type="button" className="btn icon" aria-label="Day after" disabled={date >= LAST} onClick={() => go('today', add(date, 1))}><CaretRightIcon size={17} weight="bold" /></button></div><YearStrip date={date} /></div>
        </section>
        {top.map((b) => <div key={b} className={`td-b b-${b}`}>{make[b]()}</div>)}
        <div className="td-rest" style={{ '--n': n } as CSSProperties}>{cols.map((c, i) => <div key={i} className="td-col">{c.map((b) => (b === 'sofar' ? <SoFar key={b} rings={rings} /> : b === 'wait' ? <Block key={b} title="Starts on 1 January"><p className="quiet">These cards open with the year, so nothing is recorded on the wrong day: {waiting.map((b) => NAMES[b].toLowerCase()).join(', ')}.</p><div className="row wrap td-wait"><button type="button" className="btn" onClick={() => go('settings', 'planner')}>Check my daily targets</button><button type="button" className="btn" onClick={() => setArrange(true)}>Choose my cards</button></div></Block> : <Fragment key={b}>{make[b]()}</Fragment>))}</div>)}</div>
      </div>
      <p className="td-foot"><button type="button" className="btn" onClick={() => setArrange(true)}><SlidersHorizontalIcon weight="bold" aria-hidden />Arrange this page</button></p>
      {edit && <Suspense fallback={null}><EventSheet initial={edit.e} occDate={edit.d} onClose={() => setEdit(null)} /></Suspense>}
      {arrange && <Arrange onClose={() => setArrange(false)} />}
    </div>
  );
}

/** The week at a glance: how full each day is, one tap to open it. */
function Week({ date }: { date: ISO }) {
  const { weekStart } = useSettings(); const events = useAll('events'); const tasks = useAll('tasks'); const week = startOfWeek(date, weekStart); const from = week < FIRST ? FIRST : add(week, 6) > LAST ? add(LAST, -6) : week; const now = today();
  const load = useMemo(() => { const to = add(from, 6); const m = byDay(occurrences(events, from, to), from, to); return (d: ISO) => (m.get(d)?.length ?? 0) + tasks.filter((t) => t.date === d && !t.done).length; }, [events, tasks, from]);
  return <div className="td-week" role="group" aria-label="This week">{Array.from({ length: 7 }, (_, i) => add(from, i)).map((d) => { const n = load(d); return <button type="button" key={d} aria-current={d === date ? 'date' : undefined} className={d === now ? 'now' : ''} onClick={() => go('today', d)}><span className="fig">{day3(dow(d))}</span><b className="head num">{dom(d)}</b><span className="td-load" aria-hidden>{Array.from({ length: Math.min(4, n) }, (_, k) => <i key={k} />)}</span><span className="sr">, {n} {n === 1 ? 'thing' : 'things'}</span></button>; })}</div>;
}
function SoFar({ rings }: { rings: { id: string; label: string; v: number; of: number; show: string }[] }) {
  return <Block title="The day so far" className="td-sofar"><div className="sf"><div className="sf-rings">{rings.map((r, i) => <Ring key={r.id} value={r.v / r.of} size={150 - i * 36} width={9} tone={TONES[i]} label={`${r.label}: ${r.show}`} />)}</div>
    <dl>{rings.map((r, i) => <div key={r.id}><dt><i className="dot" style={{ background: `var(--${TONES[i]})` }} />{r.label}</dt><dd className="fig quiet small">{r.show}</dd><dd className="head num sf-pc">{Math.round(Math.min(1, r.v / r.of) * 100)}<small>%</small></dd></div>)}</dl></div></Block>;
}

function Arrange({ onClose }: { onClose: () => void }) {
  const s = useSettings(); const list = [...s.today.filter((b): b is BlockId => b in NAMES), ...TODAY_BLOCKS.filter((b) => !s.today.includes(b))].filter((b) => cardOn(s, b));
  const shown = s.today.filter((b) => cardOn(s, b)); const swap = (i: number, n: number) => { const a = [...shown]; [a[i], a[i + n]] = [a[i + n], a[i]]; setSettings({ today: [...a, ...s.today.filter((b) => !cardOn(s, b))] }); };
  return <Sheet title="Arrange this page" onClose={onClose}><p className="quiet small">Keep only what you use. Hidden cards keep their data.</p><ul className="lines">{list.map((b) => { const i = shown.indexOf(b); const on = i >= 0; return <li key={b}><label className="row grow"><input type="checkbox" checked={on} onChange={() => { setSettings({ today: on ? s.today.filter((x) => x !== b) : [...s.today, b] }); if (b === 'cycle' && !on && !s.cycle?.on) setSettings({ cycle: { length: 28, period: 5, ...s.cycle, on: true } }); }} />{NAMES[b]}</label>{on && <><button type="button" className="btn icon bare" aria-label={`Move ${NAMES[b]} up`} disabled={i === 0} onClick={() => swap(i, -1)}>↑</button><button type="button" className="btn icon bare" aria-label={`Move ${NAMES[b]} down`} disabled={i === shown.length - 1} onClick={() => swap(i, 1)}>↓</button></>}</li>; })}</ul></Sheet>;
}

import { Fragment, useEffect, useMemo, useState } from 'react';
import { clock, duration, nowMin, phase, short, today, type ISO } from '@/lib/date';
import type { Occ } from '@/lib/recur';
import { href } from '@/lib/route';
import type { Event } from '@/store/schema';
import { act, getLog, patch, useAll, useSettings } from '@/store/store';
import { Blank, Block, Sticker } from '@/ui/kit';
import { gaps, busyOf, minsOf, planDay, type DayPlan } from './brain';
import { toggleTask } from './Tasks';

const tasksLeft = (o: DayPlan) => (o.left.length ? 'No room for more today.' : 'Your list is empty, so there is nothing to place.');

/** The day from top to bottom: fixed plans as tape, tasks with a time as stickers, free stretches named. */
export function PlanWidget({ date, occ, ask = 0, onEvent }: { date: ISO; occ: Occ[]; /** goes up each time “Plan my day” is pressed */ ask?: number; onEvent: (e: Partial<Event>, d: ISO) => void }) {
  const s = useSettings(); const tasks = useAll('tasks'); const cats = useAll('cats'); const slot = useMemo(() => new Map(cats.map((c) => [c.id, c.slot])), [cats]); const isToday = date === today() && phase() !== 'before'; const now = isToday ? nowMin() : null; const t = (m: number) => clock(m, s.h24);
  const [offer, setOffer] = useState<DayPlan | null>(null);
  const mine = tasks.filter((x) => x.date === date || (!x.done && isToday && x.date && x.date < date)); const wake = s.targets.wake ?? 420; const bed = s.targets.bed ?? 1350;
  const allDay = occ.filter((o) => o.ev.start === undefined || o.end > o.date); const timed = occ.filter((o) => o.ev.start !== undefined && o.end === o.date); const slotted = mine.filter((x) => x.at !== undefined);
  const free = gaps(busyOf(timed, slotted), Math.max(wake, now ?? 0), bed < 720 ? 1410 : bed, 60);
  const rows = [
    ...timed.map((o) => ({ at: o.ev.start!, end: o.ev.end ?? o.ev.start! + 60, el: <button type="button" className="dp-ev" onClick={() => onEvent(o.ev, o.date)}>{o.ev.title}<small>{[duration((o.ev.end ?? o.ev.start! + 60) - o.ev.start!), o.ev.place].filter(Boolean).join(', ')}</small></button>, key: o.key, slot: slot.get(o.ev.cat) ?? 1 })),
    ...slotted.map((x) => ({ at: x.at!, end: x.at! + minsOf(x), key: x.id, el: <span className="row dp-task"><span className={x.done ? 'strike' : ''}>{x.title}</span><Sticker size={28} on={!!x.done} label={`Done: ${x.title}`} onToggle={() => toggleTask(x)} /></span> })),
    ...(rows0(free)),
  ].sort((a, b) => a.at - b.at);
  function rows0(g: typeof free) { return timed.length + slotted.length ? g.map((x) => ({ at: x.from, end: x.to, key: `g${x.from}`, free: true, el: <span className="quiet small">Free for {duration(x.to - x.from)}</span> })) : []; }
  const make = () => setOffer(planDay({ tasks: mine, occ: timed, day: date, now, wake, bed, energy: getLog(date, 'mood')?.energy }));
  const accept = () => { const p = offer!; act(p.placed.length === 1 ? 'One task has a time' : `${p.placed.length} tasks have a time`, () => p.placed.forEach((x) => patch('tasks', x.task.id, { at: x.at, date }))); setOffer(null); };
  const open = mine.filter((x) => !x.done && x.at === undefined).length;
  useEffect(() => { if (ask) make(); }, [ask]); // eslint-disable-line
  let nowDone = now === null; let part = '';
  return <Block title={isToday ? 'Today’s plan' : `Plan for ${short(date)}`} aside={<a href={href('calendar', 'day', date)}>Open calendar</a>}>
    {allDay.length > 0 && <ul className="dp-days">{allDay.map((o) => <li key={o.key} className={`s${slot.get(o.ev.cat) ?? 1}`}><span className="quiet">All day</span><i className="dot" /><button type="button" className="dp-ev" onClick={() => onEvent(o.ev, o.date)}>{o.ev.title}{o.end > o.date && <small>{o.end === date ? 'last day' : `until ${short(o.end)}`}</small>}</button></li>)}</ul>}
    {rows.length > 0 ? <ol className="dp">{rows.map((r) => { const line = !nowDone && r.end > now!; if (line) nowDone = true; const p = r.at < 720 ? 'Morning' : r.at < 1020 ? 'Afternoon' : 'Evening'; const label = p !== part && (part = p); return <Fragment key={r.key}>{label && <li className="dp-part">{label}</li>}<li className={`${'slot' in r ? `s${r.slot}` : ''} ${'free' in r ? 'dp-free' : ''} ${now !== null && r.end <= now ? 'dp-past' : ''} ${line ? 'dp-now' : ''}`}><time>{t(r.at)}</time><i className="dp-pin" />{r.el}</li></Fragment>; })}</ol>
      : <Blank action={<button type="button" className="btn" onClick={() => onEvent({ date, start: 600, end: 660 }, date)}>Add a plan</button>}>{allDay.length ? 'No fixed times.' : 'Nothing fixed. The whole day is yours.'}</Blank>}
    {open > 0 && !offer && !isToday && <button type="button" className="btn dp-go" onClick={make}>Fit my to-dos into this day</button>}
    {offer && <div className="dp-offer" role="region" aria-label="Suggested plan"><p className="small"><b>{offer.placed.length ? 'Here is a plan.' : tasksLeft(offer)}</b> You have {duration(offer.free)} free. This uses at most {duration(offer.budget)} of it, because the rest always goes somewhere.</p>
      <ul className="lines small">{offer.placed.map((p) => <li key={p.task.id}><time className="num">{t(p.at)}</time><span className="grow">{p.task.title} <span className="quiet">({p.why})</span></span><span className="quiet num">{duration(p.mins)}</span></li>)}{offer.left.map((l) => <li key={l.task.id} className="quiet"><span>Not today</span><span className="grow">{l.task.title}: {l.why}</span></li>)}</ul>
      <div className="row">{offer.placed.length > 0 && <button type="button" className="btn main" onClick={accept}>Use this plan</button>}<button type="button" className="btn" onClick={() => setOffer(null)}>No thanks</button></div></div>}
  </Block>;
}

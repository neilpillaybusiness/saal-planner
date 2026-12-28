import { PlusIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { short, add, clampDay, clock, diff, LAST, long, relative, today, type ISO } from '@/lib/date';
import { byDay, occurrences, type Occ } from '@/lib/recur';
import type { Event, Task } from '@/store/schema';
import { patch, useSettings } from '@/store/store';
import { Blank, Sticker } from '@/ui/kit';
import type { SlotOf } from './common';
import { TaskSheet } from '../today/Tasks';

interface Props { from: ISO; events: Event[]; tasks: Task[]; slotOf: SlotOf; onDay: (d: ISO) => void; onEvent: (o: Occ) => void; onNew: (e: Partial<Event>) => void }
const PAGE = 60;

export function Agenda({ from, events, tasks, slotOf, onDay, onEvent, onNew }: Props) {
  const { h24 } = useSettings(); const [count, setCount] = useState(PAGE); const now = today();
  const to = clampDay(add(from, count - 1)); const [edit, setEdit] = useState<Task>();
  const map = byDay(occurrences(events, from, to), from, to);
  // Anything unfinished from before shows under today, as it does on the Today page.
  const due = tasks.flatMap((t) => (!t.date ? [] : t.date < now && !t.done && now >= from && now <= to ? [{ t, d: now }] : t.date >= from && t.date <= to ? [{ t, d: t.date }] : []));
  const days = [...new Set([...map.keys(), ...due.map((x) => x.d)])].sort();

  return (
    <div className="cal-agenda">
      {days.map((d) => (
        <section key={d} className="block cal-agday">
          <header>
            <h2><button type="button" onClick={() => onDay(d)}>{long(d)}</button></h2>
            {Math.abs(diff(d, now)) <= 1 && <div className="aside">{relative(d, now)}</div>}
          </header>
          <ul className="lines">
            {(map.get(d) ?? []).map((o) => (
              <li key={o.key}><button type="button" className="cal-row" onClick={() => onEvent(o)}>
                <span className="cal-when num">{o.ev.start === undefined ? 'All day' : o.date === d ? clock(o.ev.start, h24) : 'Continues'}</span>
                <i className={`dot s${slotOf(o.ev)}`} />
                <span className="grow"><b>{o.ev.title}</b>
                  {(o.ev.place || o.end > o.date) && <span className="quiet small">{[o.end > o.date && `day ${diff(d, o.date) + 1} of ${diff(o.end, o.date) + 1}`, o.ev.place].filter(Boolean).join(', ')}</span>}
                </span>
              </button></li>
            ))}
            {due.filter((x) => x.d === d).map(({ t }) => (
              <li key={t.id}><span className="cal-when num">{t.at === undefined ? 'To-do' : clock(t.at, h24)}</span>
                <Sticker on={!!t.done} size={22} label={`Done: ${t.title}`} onToggle={() => patch('tasks', t.id, t.done ? { done: undefined, doneAt: undefined } : { done: 1, doneAt: Date.now() })} />
                <button type="button" className={`grow ${t.done ? 'strike' : ''}`} onClick={() => setEdit(t)}>{t.title}{t.date! < d && <small className="quiet"> from {short(t.date!)}</small>}</button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!days.length && <Blank action={<button type="button" className="btn main" onClick={() => onNew({ date: from })}><PlusIcon weight="bold" aria-hidden />Add event</button>}>Events and dated to-dos are listed here by day. There is nothing between {long(from)} and {long(to)}.</Blank>}
      {to < LAST && <button type="button" className="btn" onClick={() => setCount(count + PAGE)}>Show more days</button>}
      {edit && <TaskSheet t={edit} onClose={() => setEdit(undefined)} />}
    </div>
  );
}

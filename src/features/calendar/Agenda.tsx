import { PlusIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { add, clock, diff, long, relative, today, year, type ISO } from '@/lib/date';
import { byDay, occurrences, type Occ } from '@/lib/recur';
import type { Event, Task } from '@/store/schema';
import { patch, useSettings } from '@/store/store';
import { Blank, Sticker } from '@/ui/kit';
import type { SlotOf } from './common';

interface Props { from: ISO; events: Event[]; tasks: Task[]; slotOf: SlotOf; onDay: (d: ISO) => void; onEvent: (o: Occ) => void; onNew: (e: Partial<Event>) => void }
const PAGE = 60;

export function Agenda({ from, events, tasks, slotOf, onDay, onEvent, onNew }: Props) {
  const { h24 } = useSettings(); const [count, setCount] = useState(PAGE); const now = today();
  const to = add(from, count - 1);
  const map = byDay(occurrences(events, from, to), from, to);
  const due = tasks.filter((t) => t.date && t.date >= from && t.date <= to);
  const days = [...new Set([...map.keys(), ...due.map((t) => t.date!)])].sort();

  return (
    <div className="cal-agenda">
      {days.map((d) => (
        <section key={d} className="block cal-agday">
          <header>
            <h2><button type="button" onClick={() => onDay(d)}>{long(d)}{year(d) !== year(now) && ` ${year(d)}`}</button></h2>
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
            {due.filter((t) => t.date === d).map((t) => (
              <li key={t.id}><span className="cal-when num">{t.at === undefined ? 'Task' : clock(t.at, h24)}</span>
                <Sticker on={!!t.done} size={22} label={`Done: ${t.title}`} onToggle={() => patch('tasks', t.id, t.done ? { done: undefined, doneAt: undefined } : { done: 1, doneAt: Date.now() })} />
                <span className={`grow ${t.done ? 'strike' : ''}`}>{t.title}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {!days.length && <Blank action={<button type="button" className="btn main" onClick={() => onNew({ date: from })}><PlusIcon weight="bold" aria-hidden />Add an event</button>}>Events and dated tasks are listed here by day. There is nothing between {long(from)} and {long(to)}.</Blank>}
      <button type="button" className="btn" onClick={() => setCount(count + PAGE)}>Show {PAGE} more days</button>
    </div>
  );
}

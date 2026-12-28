import { PlusIcon } from '@phosphor-icons/react';
import { useId, useState } from 'react';
import { YEAR } from '@/brand';
import { add, clampDay, dow, nowMin, short, today, type ISO } from '@/lib/date';
import { entryInYear, type Parsed } from '@/lib/parse';
import { act, put, useAll, useSettings } from '@/store/store';
import { Seg } from '@/ui/kit';
import { catFor } from './common';
import './quickadd.css';

type Kind = Parsed['kind'];

/** One line in, an event or a task out. Used on Today, in the Add sheet and by the calendar. */
export function QuickAdd({ date, autoFocus, onDone, big }: { date?: ISO; autoFocus?: boolean; onDone?: () => void; big?: boolean }) {
  const [text, setText] = useState('');
  const [forced, setForced] = useState<Kind>();
  const [problem, setProblem] = useState('');
  const cats = useAll('cats'); const { h24 } = useSettings(); const id = useId();
  const p = entryInYear(text, { today: today(), min: nowMin(), h24 });
  const kind = forced ?? p.kind;
  const cat = catFor(cats, p.catHint);
  // A day chosen by the screen you are on wins over one the words did not name.
  let day = !p.dated && date ? date : p.date;
  if (!day && p.start !== undefined) day = today();
  if (day) day = clampDay(day);
  if (day && p.repeat?.days?.length) for (let i = 0; i < 7 && !p.repeat.days.includes(dow(day)); i++) day = clampDay(add(day, 1));
  const noDay = !!day && !!p.repeat?.days?.length && !p.repeat.days.includes(dow(day)); // on 31 December there may be no such weekday left
  if (!day && kind === 'event') day = date ?? today();

  const bits = [...p.bits];
  if (!p.dated && day && day !== p.date) { const i = p.date ? bits.findIndex((b) => b.includes(short(p.date!))) : -1; if (i >= 0) bits[i] = short(day); else bits.unshift(short(day)); }
  if (kind === 'event' && p.start === undefined && text.trim()) bits.push('all day');
  if (kind === 'event' && cat && !p.catHint) bits.push(cat.name);

  const save = () => {
    if (p.outside || noDay) { setProblem(`This planner only covers ${YEAR}.`); return; }
    if (!p.title) { setProblem(text.trim() ? 'Add a few words saying what it is, such as "Dentist".' : 'Type what to add, such as "Dentist Tue 11am".'); return; }
    act(`Added ${p.title}`, () => {
      if (kind === 'task') put('tasks', { title: p.title, date: day, pri: p.pri ?? 2, mins: p.mins, at: day ? p.start : undefined, order: Date.now() });
      else {
        const start = p.start; const end = start === undefined ? undefined : p.end ?? Math.min(1440, start + 60);
        const span = p.endDate && p.date ? clampDay(p.endDate) : undefined;
        put('events', { title: p.title, date: day!, endDate: span, start, end, cat: cat?.id ?? 'me', repeat: p.repeat });
      }
    });
    setText(''); setForced(undefined); setProblem(''); onDone?.();
  };

  return (
    <form className={`qa ${big ? 'qa-big' : ''}`} onSubmit={(e) => { e.preventDefault(); save(); }}>
      <label className="sr" htmlFor={id}>Add an event or to-do in your own words</label>
      <div className="qa-line">
        <input id={id} className="input" value={text} autoFocus={autoFocus} autoComplete="off" enterKeyHint="done" placeholder="Add a thing. A time puts it on the calendar"
          aria-invalid={!!problem} aria-describedby={`${id}-read`} onChange={(e) => { setText(e.target.value); setProblem(''); }} />
        <button type="submit" className={`btn main ${text.trim() ? '' : 'idle'}`} aria-label="Add"><PlusIcon size={19} weight="bold" /></button>
      </div>
      <div id={`${id}-read`} className="qa-read" aria-live="polite">
        {problem ? <p className="qa-problem">{problem}</p> : text.trim() ? <>
          <Seg label="Save as" value={kind} onChange={setForced} options={[{ v: 'event', label: 'Event' }, { v: 'task', label: 'To-do' }]} />
          <ul className="qa-bits" aria-label="Understood as">{bits.map((b) => <li key={b}>{b}</li>)}</ul>
        </> : <p className="quiet small">Try “gym mon wed 7am” or “send invoice by Friday”.</p>}
      </div>
    </form>
  );
}

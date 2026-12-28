import { YEAR } from '@/brand';
import { TrashIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { clampDay, inYear, FIRST, LAST, add, clock, diff, dow, fromHHMM, hhmm, isISO, long, short, today, day3, type ISO } from '@/lib/date';
import type { Event, Repeat } from '@/store/schema';
import { act, del, put, uid, useAll, useSettings } from '@/store/store';
import { Chip, Field, Num, Sheet } from '@/ui/kit';
import { catFor, sortCats } from './common';
import { applyEdit, removeOcc, repeatKind, type Draft, type RepeatKind, type Scope } from './series';
import './calendar.css';

interface Props { initial: Partial<Event>; occDate?: ISO; onClose: () => void }

/** Create or change an event. Mount it only while open. */
export function EventSheet({ initial, occDate, onClose }: Props) {
  if (initial.feed) return <ReadOnly ev={initial as Event} occDate={occDate} onClose={onClose} />;
  return <Editor initial={initial} occDate={occDate} onClose={onClose} />;
}

function ReadOnly({ ev, occDate, onClose }: { ev: Event; occDate?: ISO; onClose: () => void }) {
  const feeds = useAll('feeds'); const { h24 } = useSettings(); const d = occDate ?? ev.date;
  const name = feeds.find((f) => f.id === ev.feed)?.name ?? 'a subscribed calendar';
  return <Sheet title={ev.title} onClose={onClose}>
    <p><b>{long(d)}</b>{ev.endDate && <> to <b>{long(add(d, diff(ev.endDate, ev.date)))}</b></>}{ev.start !== undefined && <>, {clock(ev.start, h24)}{ev.end !== undefined && ` to ${clock(ev.end, h24)}`}</>}</p>
    {ev.place && <p>{ev.place}</p>}{ev.note && <p className="cal-note">{ev.note}</p>}
    <p className="quiet small">This comes from {name}, so it is read only here. Change it in the calendar it came from.</p>
  </Sheet>;
}

function Editor({ initial, occDate, onClose }: Props) {
  const cats = sortCats(useAll('cats'));
  const editing = !!initial.id && !!initial.date;
  const first = occDate ?? initial.date ?? today();
  const length = initial.endDate && initial.date ? Math.max(0, diff(initial.endDate, initial.date)) : 0;
  const [title, setTitle] = useState(initial.title ?? '');
  const [allDay, setAllDay] = useState(initial.start === undefined);
  const [date, setDate] = useState(first);
  const [endDate, setEndDate] = useState(add(first, length));
  const [start, setStart] = useState(initial.start ?? 540);
  const [end, setEnd] = useState(initial.end ?? Math.min(1440, (initial.start ?? 540) + 60));
  const [cat, setCat] = useState(initial.cat ?? catFor(cats)?.id ?? 'me');
  const [kind, setKind] = useState<RepeatKind>(repeatKind(initial.repeat, initial.date ?? first));
  const [days, setDays] = useState<number[]>(initial.repeat?.days ?? [dow(first)]);
  const [every, setEvery] = useState<number | undefined>(initial.repeat?.every ?? 2);
  const [unit, setUnit] = useState<Repeat['freq']>(initial.repeat?.freq ?? 'week');
  const [until, setUntil] = useState(initial.repeat?.until ?? '');
  const [place, setPlace] = useState(initial.place ?? '');
  const [note, setNote] = useState(initial.note ?? '');
  const [ask, setAsk] = useState<'save' | 'delete'>();
  const [problem, setProblem] = useState('');
  const { weekStart } = useSettings();

  const repeating = editing && !!initial.repeat;
  const freq: Repeat['freq'] = kind === 'custom' ? unit : kind === 'weekdays' ? 'week' : kind === 'none' ? 'day' : kind;
  const picks = kind === 'weekdays' ? [1, 2, 3, 4, 5] : freq === 'week' ? days : undefined;
  const repeat: Repeat | undefined = kind === 'none' ? undefined
    : { freq, every: kind === 'custom' ? Math.max(1, Math.round(every ?? 1)) : 1, ...(picks?.length ? { days: picks } : {}), ...(until ? { until } : {}), ...(initial.repeat?.except ? { except: initial.repeat.except } : {}) };
  const patternChanged = !!initial.repeat && JSON.stringify([repeat?.freq, repeat?.every, repeat?.days, repeat?.until]) !== JSON.stringify([initial.repeat.freq, initial.repeat.every, initial.repeat.days, initial.repeat.until]);

  const draft = (): Draft => {
    const overnight = !allDay && endDate <= date && end <= start; const cut = overnight && date === LAST; // the year ends at midnight
    const last = clampDay(overnight ? add(date, 1) : endDate);
    return { title: title.trim(), date, endDate: last > date ? last : undefined, start: allDay ? undefined : start, end: allDay ? undefined : cut ? 1440 : end, cat, repeat, place: place.trim() || undefined, note: note.trim() || undefined };
  };

  const commit = (scope: Scope) => {
    const d = draft(); const id = uid();
    if (!editing) act(`Added ${d.title}`, () => put('events', d));
    else act(`Saved ${d.title}`, () => { for (const doc of applyEdit(initial as Event, first, d, scope, id)) put('events', doc); });
    onClose();
  };
  const remove = (scope: Scope) => {
    act(`Deleted ${initial.title}`, () => { const r = removeOcc(initial as Event, first, scope); if ('remove' in r) del('events', r.remove); else put('events', r.save); });
    onClose();
  };
  const submit = () => {
    if (!title.trim()) return setProblem('Give it a name, such as "Dentist".');
    if (!isISO(date) || !isISO(endDate)) return setProblem('Pick a start and an end date.');
    if (!inYear(date) || !inYear(endDate)) return setProblem(`This planner only covers ${YEAR}.`);
    if (endDate < date) return setProblem('The end date is before the start date. Move one of them.');
    if (until && until < date) return setProblem('The repeat ends before it starts. Set a later end date or clear it.');
    if (repeating) setAsk('save'); else commit('every');
  };
  const moveStart = (v: string) => { if (isISO(v) && isISO(date) && isISO(endDate)) setEndDate(add(v, Math.max(0, diff(endDate, date)))); setDate(v); };
  const moveTime = (v: string) => { if (!v) return; const m = fromHHMM(v); setEnd(Math.min(1440, m + Math.max(15, end - start))); setStart(m); };

  const scopes: [Scope, string][] = [...(ask === 'save' && patternChanged ? [] : [['one', 'Only this one'] as [Scope, string]]), ['later', 'This and later'], ['every', 'Every one']];
  const foot = ask ? (
    <div className="cal-ask" role="group" aria-label={ask === 'save' ? 'Save which events' : 'Delete which events'}>
      <p>{ask === 'save' ? 'Save the change to' : 'Delete'}{isISO(first) && ` (this one is ${short(first)})`}</p>
      {scopes.map(([s, label], i) => <button type="button" key={s} autoFocus={i === 0} className={`btn ${ask === 'delete' ? 'danger' : ''}`} onClick={() => (ask === 'save' ? commit(s) : remove(s))}>{label}</button>)}
      <button type="button" className="btn bare" onClick={() => setAsk(undefined)}>Cancel</button>
    </div>
  ) : <>
    {editing ? <button type="button" className="btn danger" onClick={() => (repeating ? setAsk('delete') : remove('every'))}><TrashIcon weight="bold" aria-hidden />Delete</button> : <span />}
    <button type="submit" className="btn main">{editing ? 'Save event' : 'Add event'}</button>
  </>;

  return (
    <Sheet title={editing ? 'Edit event' : 'New event'} onClose={onClose} onSubmit={submit} foot={foot}>
      <Field label="What"><input className="input" value={title} autoFocus={!editing} onChange={(e) => { setTitle(e.target.value); setProblem(''); }} /></Field>
      {problem && <p className="cal-problem" role="alert">{problem}</p>}
      <label className="cal-check"><input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />All day</label>
      <div className="cal-pair">
        <Field label="Starts"><input type="date" min={FIRST} max={LAST} className="input num" value={date} required onChange={(e) => moveStart(e.target.value)} /></Field>
        {!allDay && <Field label="At"><input type="time" className="input num" value={hhmm(start)} onChange={(e) => moveTime(e.target.value)} /></Field>}
      </div>
      <div className="cal-pair">
        <Field label="Ends"><input type="date" max={LAST} className="input num" value={endDate} min={date} required onChange={(e) => setEndDate(e.target.value)} /></Field>
        {!allDay && <Field label="At" hint={endDate <= date && end <= start ? 'Runs into the next day' : undefined}><input type="time" className="input num" value={hhmm(end % 1440)} onChange={(e) => { if (e.target.value) setEnd(fromHHMM(e.target.value) || 1440); }} /></Field>}
      </div>
      <fieldset className="field"><legend>Category</legend>
        <div className="row wrap">{cats.map((c) => <Chip key={c.id} slot={c.slot} on={cat === c.id} onClick={() => setCat(c.id)}>{c.name}</Chip>)}</div>
      </fieldset>
      <Field label="Repeats"><select className="input" value={kind} onChange={(e) => setKind(e.target.value as RepeatKind)}>
        <option value="none">Does not repeat</option><option value="day">Every day</option><option value="weekdays">Every weekday</option><option value="week">Every week</option><option value="month">Every month</option><option value="year">Every year</option><option value="custom">Every few days, weeks, months or years</option>
      </select></Field>
      {kind === 'custom' && <div className="cal-pair">
        <Field label="Every"><Num value={every} min={1} step={1} onChange={setEvery} /></Field>
        <Field label="Unit"><select className="input" value={unit} onChange={(e) => setUnit(e.target.value as Repeat['freq'])}><option value="day">days</option><option value="week">weeks</option><option value="month">months</option><option value="year">years</option></select></Field>
      </div>}
      {(kind === 'week' || (kind === 'custom' && unit === 'week')) && <fieldset className="field"><legend>On</legend>
        <div className="row wrap cal-days">{Array.from({ length: 7 }, (_, i) => (i + weekStart) % 7).map((d) => <Chip key={d} on={days.includes(d)} onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}>{day3(d)}</Chip>)}</div>
      </fieldset>}
      {kind !== 'none' && <Field label="Until" hint="Leave empty to repeat to the end of the year"><input type="date" max={LAST} className="input num" value={until} min={date} onChange={(e) => setUntil(e.target.value)} /></Field>}
      <Field label="Place"><input className="input" value={place} onChange={(e) => setPlace(e.target.value)} /></Field>
      <Field label="Note"><textarea className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
    </Sheet>
  );
}

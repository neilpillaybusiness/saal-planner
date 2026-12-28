import { useState } from 'react';
import { DAYS, day3, today } from '@/lib/date';
import { act, del, patch, put, useSettings } from '@/store/store';
import { AREAS, areaOf, type Area, type Habit, type Slot } from '@/store/schema';
import { Field, Seg, Sheet, Stepper } from '@/ui/kit';
import { COLOUR_NAMES, STARTERS } from './starters';

type Kind = 'daily' | 'days' | 'weekly';
const WARNED = 'saal-habits-warned';

export function HabitSheet({ habit, count, onClose }: { habit?: Habit; count: number; onClose: () => void }) {
  const { weekStart } = useSettings();
  const [name, setName] = useState(habit?.name ?? '');
  const [kind, setKind] = useState<Kind>(habit?.days.length ? 'days' : habit?.per && habit.per < 7 ? 'weekly' : 'daily');
  const [days, setDays] = useState<number[]>(habit?.days.length ? habit.days : [1, 3, 5]);
  const [per, setPer] = useState(habit?.per ?? 3);
  const [area, setArea] = useState<Area>(habit?.area ?? 'body');
  const [slot, setSlot] = useState<Slot>(habit?.slot ?? areaOf('body').slot);
  const [tiny, setTiny] = useState(habit?.tiny ?? '');
  const [warn] = useState(() => !habit && count >= 5 && !localStorage.getItem(WARNED));
  const pickArea = (a: Area) => { setArea(a); if (!habit) setSlot(areaOf(a).slot); };
  const save = () => {
    if (!name.trim() || (kind === 'days' && !days.length)) return;
    const fields = { name: name.trim(), days: kind === 'days' ? days : [], per: kind === 'weekly' ? per : undefined, area, slot, tiny: tiny.trim() || undefined };
    if (habit) patch('habits', habit.id, fields);
    else put('habits', { ...fields, since: today(), order: Date.now() });
    if (warn) localStorage.setItem(WARNED, '1');
    onClose();
  };
  return (
    <Sheet title={habit ? 'Edit habit' : 'Add a habit'} onClose={onClose} onSubmit={save} foot={<>
      {habit ? <span className="row">
        <button type="button" className="btn" onClick={() => { act(`${habit.archived ? 'Restored' : 'Archived'} ${habit.name}`, () => patch('habits', habit.id, { archived: habit.archived ? undefined : 1 })); onClose(); }}>{habit.archived ? 'Restore' : 'Archive'}</button>
        <button type="button" className="btn danger" onClick={() => { act(`Deleted ${habit.name}`, () => del('habits', habit.id)); onClose(); }}>Delete</button>
      </span> : <button type="button" className="btn bare" onClick={onClose}>Cancel</button>}
      <button type="submit" className="btn main" disabled={!name.trim() || (kind === 'days' && !days.length)}>{habit ? 'Save habit' : 'Add habit'}</button>
    </>}>
      {warn && <p className="habits-note" role="status">You already have {count} going. Fewer tends to stick better, so you might archive one first. Your call.</p>}
      <Field label="Habit"><input className="input" value={name} onChange={(e) => setName(e.target.value)} required autoFocus={!habit} /></Field>
      <Field label="Area"><select className="input" value={area} onChange={(e) => pickArea(e.target.value as Area)}>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
      {!habit && <div className="row wrap" role="group" aria-label="Ideas for this area">{STARTERS[area].map(([n, t]) => <button type="button" key={n} className="chip" aria-pressed={name === n} onClick={() => { setName(n); setTiny(t); }}>{n}</button>)}</div>}
      <div className="field"><span>How often</span>
        <Seg label="How often" value={kind} onChange={setKind} options={[{ v: 'daily', label: 'Every day' }, { v: 'days', label: 'Certain days' }, { v: 'weekly', label: 'Times a week' }]} />
        {kind === 'days' && <div className="row wrap" role="group" aria-label="Days">{Array.from({ length: 7 }, (_, i) => (weekStart + i) % 7).map((d) => <button type="button" key={d} className="chip" aria-label={DAYS[d]} aria-pressed={days.includes(d)} onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}>{day3(d)}</button>)}</div>}
        {kind === 'weekly' && <Stepper label="times a week" value={per} onChange={setPer} min={1} max={6} />}
      </div>
      <Field label="Tiny version" hint="The smallest version that still counts, for a hard day."><input className="input" value={tiny} onChange={(e) => setTiny(e.target.value)} /></Field>
      <div className="field"><span>Colour in the year view</span><div className="habits-swatches" role="radiogroup" aria-label="Colour in the year view">{COLOUR_NAMES.map((c, i) => <button type="button" role="radio" key={c} aria-label={c} aria-checked={slot === i + 1} className={`s${i + 1}`} onClick={() => setSlot((i + 1) as Slot)} />)}</div></div>
    </Sheet>
  );
}

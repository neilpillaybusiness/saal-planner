import { ArrowDownIcon, ArrowUpIcon, PlusIcon, XIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { clampDay, FIRST, LAST, make, today } from '@/lib/date';
import { act, del, patch, put, uid } from '@/store/store';
import { AREAS, type Area, type Step } from '@/store/schema';
import { Field, Num, Sheet } from '@/ui/kit';
import { moved } from '../habits/habits.logic';
import type { G } from './goals.logic';

export function GoalSheet({ goal, year, onClose }: { goal?: G; year: number; onClose: () => void }) {
  const [title, setTitle] = useState(goal?.title ?? '');
  const [area, setArea] = useState<Area>(goal?.area ?? 'growth');
  const [why, setWhy] = useState(goal?.why ?? '');
  const [due, setDue] = useState(goal ? goal.due ?? '' : make(year, 12, 31));
  const [steps, setSteps] = useState<Step[]>(goal?.steps ?? []);
  const [counted, setCounted] = useState(!!goal?.metric);
  const [unit, setUnit] = useState(goal?.metric?.unit ?? '');
  const [from, setFrom] = useState<number | undefined>(goal?.metric?.from ?? 0);
  const [to, setTo] = useState<number | undefined>(goal?.metric?.to);
  const [now, setNow] = useState<number | undefined>(goal?.metric?.now);
  const edit = (id: string, p: Partial<Step>) => setSteps(steps.map((s) => (s.id === id ? { ...s, ...p } : s)));
  const add = () => setSteps([...steps, { id: uid(), text: '' }]);
  const noTarget = counted && (from === undefined || to === undefined || from === to);
  const save = () => {
    if (!title.trim() || noTarget) return;
    const metric = counted && from !== undefined && to !== undefined ? { unit: unit.trim(), from, to, now: now ?? from } : undefined;
    const fields = { title: title.trim(), area, why: why.trim() || undefined, due: due || undefined, year, steps: steps.filter((s) => s.text.trim()).map((s) => (s.due ? { ...s, due: clampDay(s.due) } : s)), metric };
    if (goal) patch('goals', goal.id, fields);
    else put('goals', { ...fields, since: today(), order: Date.now() } as Omit<G, 'id' | 'u'>);
    onClose();
  };
  return (
    <Sheet title={goal ? 'Edit goal' : 'Add goal'} onClose={onClose} onSubmit={save} foot={<>
      {goal ? <button type="button" className="btn danger" onClick={() => { act(`Deleted ${goal.title}`, () => del('goals', goal.id)); onClose(); }}>Delete</button> : <button type="button" className="btn bare" onClick={onClose}>Cancel</button>}
      <button type="submit" className="btn main" disabled={!title.trim() || noTarget}>{goal ? 'Save goal' : 'Add goal'}</button>
    </>}>
      <Field label="Goal"><input className="input" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus={!goal} /></Field>
      <div className="goals-two">
        <Field label="Area"><select className="input" value={area} onChange={(e) => setArea(e.target.value as Area)}>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
        <Field label="Due date"><input className="input" type="date" min={FIRST} max={LAST} value={due} onChange={(e) => setDue(e.target.value)} /></Field>
      </div>
      <Field label="Why it matters"><textarea className="input" value={why} onChange={(e) => setWhy(e.target.value)} /></Field>
      <fieldset className="stack"><legend className="goals-legend">Steps</legend>
        {steps.map((s, i) => <div key={s.id} className="goals-step-edit">
          <input className="input" aria-label={`Step ${i + 1}`} value={s.text} onChange={(e) => edit(s.id, { text: e.target.value })} autoFocus={!s.text} />
          <input className="input" type="date" min={FIRST} max={LAST} aria-label={`Date for step ${i + 1}`} value={s.due ?? ''} onChange={(e) => edit(s.id, { due: e.target.value || undefined })} />
          <span className="row">
            <button type="button" className="btn icon bare" aria-label={`Move step ${i + 1} up`} disabled={!i} onClick={() => setSteps(moved(steps, s.id, -1))}><ArrowUpIcon /></button>
            <button type="button" className="btn icon bare" aria-label={`Move step ${i + 1} down`} disabled={i === steps.length - 1} onClick={() => setSteps(moved(steps, s.id, 1))}><ArrowDownIcon /></button>
            <button type="button" className="btn icon bare" aria-label={`Remove step ${i + 1}`} onClick={() => setSteps(steps.filter((x) => x.id !== s.id))}><XIcon /></button>
          </span>
        </div>)}
        <button type="button" className="btn" onClick={add}><PlusIcon weight="bold" aria-hidden />Add a step</button>
      </fieldset>
      <label className="row goals-check"><input type="checkbox" checked={counted} onChange={(e) => setCounted(e.target.checked)} />Track a number as well</label>
      {counted && <div className="goals-two">
        <Field label="Unit"><input className="input" value={unit} onChange={(e) => setUnit(e.target.value)} /></Field>
        <Field label="Starting at"><Num value={from} onChange={setFrom} /></Field>
        <Field label="Aiming for"><Num value={to} onChange={setTo} /></Field>
        <Field label="Now at"><Num value={now} onChange={setNow} /></Field>
      </div>}
      {noTarget && <p className="small" role="status">To track a number, give a starting value and a different one to aim for, or untick the box.</p>}
    </Sheet>
  );
}

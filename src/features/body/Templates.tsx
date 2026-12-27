import { useState } from 'react';
import type { ISO } from '@/lib/date';
import type { Meal, MealTemplate } from '@/store/schema';
import { act, del, put, useAll } from '@/store/store';
import { Blank, Block, Field, Num, Sheet } from '@/ui/kit';
import { addMeal } from './AddMeal';
import { SLOTS } from './food';

type Draft = { id?: string; name: string; slot: Meal['slot']; kcal?: number; p?: number };

function Editor({ start, onClose }: { start: Draft; onClose: () => void }) {
  const [d, setD] = useState(start); const [tried, setTried] = useState(false);
  const save = () => {
    if (!d.name.trim()) return setTried(true);
    put('mealTemplates', { ...(d.id && { id: d.id }), name: d.name.trim(), slot: d.slot, ...(d.kcal !== undefined && { kcal: d.kcal }), ...(d.p !== undefined && { p: d.p }) }); onClose();
  };
  return (
    <Sheet title={d.id ? 'Edit saved meal' : 'New saved meal'} onClose={onClose} onSubmit={save}
      foot={<>{d.id ? <button type="button" className="btn danger" onClick={() => { act(`Deleted ${d.name}`, () => del('mealTemplates', d.id!)); onClose(); }}>Delete</button> : <span />}<button type="submit" className="btn main">Save meal</button></>}>
      <Field label="Name" hint={tried && !d.name.trim() ? <span role="alert">Give it a name so you can find it again.</span> : undefined}><input className="input" value={d.name} aria-invalid={tried && !d.name.trim()} onChange={(e) => setD({ ...d, name: e.target.value })} /></Field>
      <Field label="Usually eaten at"><select className="input" value={d.slot} onChange={(e) => setD({ ...d, slot: e.target.value as Meal['slot'] })}>{SLOTS.map((s) => <option key={s.v} value={s.v}>{s.label}</option>)}</select></Field>
      <Field label="kcal (optional)"><Num value={d.kcal} min={0} onChange={(kcal) => setD({ ...d, kcal })} /></Field>
      <Field label="Protein in grams (optional)"><Num value={d.p} min={0} onChange={(p) => setD({ ...d, p })} /></Field>
    </Sheet>
  );
}

export function Templates({ date }: { date: ISO }) {
  const list = useAll('mealTemplates').sort((a: MealTemplate, b) => a.name.localeCompare(b.name));
  const [edit, setEdit] = useState<Draft>();
  const fresh = () => setEdit({ name: '', slot: 'breakfast' });
  return (
    <Block title="Saved meals" aside={list.length ? <button type="button" className="link" onClick={fresh}>New</button> : undefined}>
      {!list.length ? <Blank action={<button type="button" className="btn" onClick={fresh}>Save a meal</button>}>Meals you eat often live here, one tap to log.</Blank>
        : <ul className="lines">{list.map((t) => <li key={t.id}><span className="grow">{t.name}<span className="quiet tiny body-block">{[SLOTS.find((s) => s.v === t.slot)!.label, t.kcal !== undefined && `${t.kcal} kcal`, t.p !== undefined && `${t.p} g protein`].filter(Boolean).join(', ')}</span></span><button type="button" className="btn bare" aria-label={`Edit ${t.name}`} onClick={() => setEdit(t)}>Edit</button><button type="button" className="btn" aria-label={`Add ${t.name} to this day`} onClick={() => addMeal(date, t.slot, t)}>Add</button></li>)}</ul>}
      {edit && <Editor start={edit} onClose={() => setEdit(undefined)} />}
    </Block>
  );
}

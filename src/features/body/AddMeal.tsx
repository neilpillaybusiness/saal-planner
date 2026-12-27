import { PlusIcon } from '@phosphor-icons/react/dist/csr/Plus';
import { useState } from 'react';
import { nowMin, today, type ISO } from '@/lib/date';
import { act, put, useAll } from '@/store/store';
import type { Meal } from '@/store/schema';
import { Num } from '@/ui/kit';
import { useFoodLists } from './data';
import { slotAt, SLOTS, suggest, type Suggestion } from './food';
import './body.css';

export const addMeal = (date: ISO, slot: Meal['slot'], m: { name: string; kcal?: number; p?: number }) =>
  act(`Added ${m.name}`, () => { put('meals', { date, slot, name: m.name, ...(m.kcal !== undefined && { kcal: m.kcal }), ...(m.p !== undefined && { p: m.p }), at: Date.now() }); });

const FROM = { yours: 'you have had this', saved: 'saved', ideas: 'idea', foods: 'food' } as const;

/** Type what you ate. Numbers are optional and tucked away. */
export function AddMeal({ date }: { date: ISO }) {
  const meals = useAll('meals'); const saved = useAll('mealTemplates'); const { ideas, foods } = useFoodLists();
  const [name, setName] = useState(''); const [kcal, setKcal] = useState<number>(); const [p, setP] = useState<number>();
  const [picked, setPicked] = useState<Meal['slot']>();
  const slot = picked ?? (date === today() ? slotAt(Math.floor(nowMin() / 60)) : 'lunch');
  const matches = suggest(name, meals, saved, ideas, foods);
  const done = () => { setName(''); setKcal(undefined); setP(undefined); };
  const pick = (s: Suggestion) => { addMeal(date, slot, s); done(); };
  return (
    <form className="body-add" onSubmit={(e) => { e.preventDefault(); if (!name.trim()) return; addMeal(date, slot, { name: name.trim(), kcal, p }); done(); }}>
      <div className="body-line">
        <label><span className="sr">What did you eat?</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="What did you eat?" autoComplete="off" /></label>
        <button type="submit" className={`btn icon ${name.trim() ? 'main' : 'idle'}`} aria-label="Add meal" disabled={!name.trim()}><PlusIcon weight="bold" /></button>
      </div>
      {matches.length > 0 && <ul className="lines body-suggest" aria-label="Suggestions">{matches.map((m) => <li key={m.name}><button type="button" className="body-pick grow" onClick={() => pick(m)}><span>{m.name}</span><span className="quiet tiny">{[m.hint, m.kcal !== undefined ? `${m.kcal} kcal` : '', FROM[m.from]].filter(Boolean).join(', ')}</span></button></li>)}</ul>}
      <div className="body-under">
      <label><span className="sr">Which meal</span><select className="input body-slot" value={slot} onChange={(e) => setPicked(e.target.value as Meal['slot'])}>{SLOTS.map((s) => <option key={s.v} value={s.v}>{s.label}</option>)}</select></label>
      <details className="body-more"><summary>Calories or protein</summary>
        <div className="row wrap"><label className="body-inline small">kcal <Num className="body-short" value={kcal} min={0} onChange={setKcal} /></label><label className="body-inline small">protein g <Num className="body-short" value={p} min={0} onChange={setP} /></label></div>
      </details>
      </div>
    </form>
  );
}

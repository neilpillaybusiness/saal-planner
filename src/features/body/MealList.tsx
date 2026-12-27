import { BookmarkSimpleIcon } from '@phosphor-icons/react/dist/csr/BookmarkSimple';
import { TrashIcon } from '@phosphor-icons/react/dist/csr/Trash';
import { add, type ISO } from '@/lib/date';
import type { Meal } from '@/store/schema';
import { act, del, put, say, useAll, useSettings } from '@/store/store';
import { Bar, Blank, Chip } from '@/ui/kit';
import { addMeal } from './AddMeal';
import { SLOTS, totals } from './food';

export const mealsOn = (all: Meal[], date: ISO) => all.filter((m) => m.date === date).sort((a, b) => (a.at ?? a.u) - (b.at ?? b.u));
const figures = (m: { kcal?: number; p?: number }) => [m.kcal !== undefined && `${m.kcal} kcal`, m.p !== undefined && `${m.p} g protein`].filter(Boolean).join(', ');

/** Progress appears only when there is a target and at least one meal carries a number. */
export function FoodTotals({ meals }: { meals: Meal[] }) {
  const s = useSettings(); const t = totals(meals);
  const rows = [{ key: 'kcal' as const, unit: 'kcal', goal: s.targets.kcal }, { key: 'p' as const, unit: 'g protein', goal: s.targets.protein }].filter((r) => t[r.key].total !== undefined);
  if (!rows.length) return null;
  return (
    <div className="stack body-totals">{rows.map((r) => {
      const { total, counted } = t[r.key];
      return <div key={r.key}><p className="small"><strong className="num">{total}</strong> {r.unit}{r.goal ? ` of ${r.goal}` : ''}{counted < meals.length && <span className="quiet">, counting {counted} of {meals.length} meals</span>}</p>{r.goal ? <Bar value={total!} max={r.goal} label={`${r.unit} against target`} /> : null}</div>;
    })}</div>
  );
}

export function MealList({ date }: { date: ISO }) {
  const all = useAll('meals'); const saved = useAll('mealTemplates');
  const meals = mealsOn(all, date); const before = mealsOn(all, add(date, -1));
  const save = (m: Meal) => {
    if (saved.some((t) => t.name.toLowerCase() === m.name.toLowerCase())) return say(`${m.name} is already saved`);
    act(`Saved ${m.name}`, () => { put('mealTemplates', { name: m.name, slot: m.slot, ...(m.kcal !== undefined && { kcal: m.kcal }), ...(m.p !== undefined && { p: m.p }) }); });
  };
  return (
    <div className="stack">
      {!meals.length && <Blank>Nothing logged for this day. Type a meal above; the name alone is enough.</Blank>}
      {SLOTS.map((slot) => {
        const list = meals.filter((m) => m.slot === slot.v); if (!list.length) return null;
        return <div key={slot.v}><h3>{slot.label}</h3><ul className="lines">{list.map((m) => (
          <li key={m.id}><span className="grow">{m.name}{figures(m) && <span className="quiet tiny body-block">{figures(m)}</span>}</span>
            <button type="button" className="btn icon bare" aria-label={`Save ${m.name} as a template`} title="Save as template" onClick={() => save(m)}><BookmarkSimpleIcon size={18} /></button>
            <button type="button" className="btn icon bare" aria-label={`Delete ${m.name}`} title="Delete" onClick={() => act(`Deleted ${m.name}`, () => del('meals', m.id))}><TrashIcon size={18} /></button></li>
        ))}</ul></div>;
      })}
      <FoodTotals meals={meals} />
      {before.length > 0 && <div><h3>From the day before</h3><p className="quiet small">Tap to have it again.</p><div className="row wrap body-chips">
        {before.map((m) => <Chip key={m.id} onClick={() => addMeal(date, m.slot, m)}>{m.name}</Chip>)}
        {before.length > 1 && <button type="button" className="link" onClick={() => act(`Added ${before.length} meals`, () => before.forEach((m) => addMeal(date, m.slot, m)))}>Add all {before.length}</button>}
      </div></div>}
    </div>
  );
}

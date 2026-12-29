import { TrashIcon } from '@phosphor-icons/react/dist/csr/Trash';
import { useState, type CSSProperties } from 'react';
import type { ISO } from '@/lib/date';
import type { Workout } from '@/store/schema';
import { act, del, put, setLog, useAll, useLog, useSettings } from '@/store/store';
import { Bar } from '@/ui/kit';
import './body.css';

export const KINDS: { v: Workout['kind']; label: string }[] = [{ v: 'walk', label: 'Walk' }, { v: 'strength', label: 'Strength' }, { v: 'cardio', label: 'Cardio' }, { v: 'yoga', label: 'Yoga' }, { v: 'mobility', label: 'Mobility' }, { v: 'sport', label: 'Sport' }];
export const kindName = (k: Workout['kind']) => KINDS.find((x) => x.v === k)!.label;
export const logWorkout = (w: { date: ISO; name: string; mins: number; kind: Workout['kind']; effort?: Workout['effort']; note?: string }) => act(`Logged ${w.name}`, () => { put('workouts', w); });

export function WorkoutList({ date }: { date: ISO }) {
  const list = useAll('workouts').filter((w) => w.date === date);
  if (!list.length) return null;
  return <ul className="lines">{list.map((w) => <li key={w.id}><span className="grow body-own">{w.name}<span className="quiet tiny fig body-block">{[`${w.mins} min`, w.sets && `${w.sets.length} ${w.sets.length === 1 ? 'set' : 'sets'}`, w.effort && `effort ${w.effort} of 5`, w.note].filter(Boolean).join(', ')}</span></span><button type="button" className="btn icon bare" aria-label={`Delete ${w.name}`} title="Delete" onClick={() => act(`Deleted ${w.name}`, () => del('workouts', w.id))}><TrashIcon size={18} /></button></li>)}</ul>;
}

const JUMPS = [-1000, -250, 250, 1000];

/** The day's steps against the target. Typed numbers save when you leave the box or press Enter. */
export function Steps({ date }: { date: ISO }) {
  const goal = useSettings().targets.steps; const saved = useLog(date, 'steps')?.n;
  const [draft, setDraft] = useState<{ date: ISO; text: string }>();
  const text = draft?.date === date ? draft.text : saved === undefined ? '' : saved.toLocaleString();
  const set = (n: number | undefined) => { setLog(date, 'steps', n === undefined ? null : { n: Math.max(0, Math.round(n)) }); setDraft(undefined); };
  const commit = () => { if (draft?.date === date) set(draft.text ? Number(draft.text) : undefined); };
  return (
    <div className="body-steps">
      <form className="body-steps-n" onSubmit={(e) => { e.preventDefault(); commit(); }}>
        <input className="head num" type="text" inputMode="numeric" aria-label="Steps for this day" placeholder="0" value={text} style={{ '--w': `${Math.max(1, text.length) * 0.48 + 0.1}em` } as CSSProperties}
          onChange={(e) => setDraft({ date, text: e.target.value.replace(/\D/g, '').slice(0, 6) })} onBlur={commit} />
        <span className="head quiet">/ {goal.toLocaleString()} steps</span>
      </form>
      <Bar value={saved ?? 0} max={goal} label="Steps against target" />
      <div className="body-jumps">{JUMPS.map((j) => <button key={j} type="button" className="btn fig" disabled={j < 0 && !saved} aria-label={`${j > 0 ? 'Add' : 'Take off'} ${Math.abs(j).toLocaleString()} steps`} onClick={() => set((saved ?? 0) + j)}>{j > 0 ? '+' : '\u2212'}{Math.abs(j).toLocaleString()}</button>)}</div>
    </div>
  );
}

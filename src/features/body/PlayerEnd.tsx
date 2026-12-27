import { useState } from 'react';
import { long, type ISO } from '@/lib/date';
import type { Workout } from '@/store/schema';
import { del, patch, put } from '@/store/store';
import { Seg } from '@/ui/kit';
import type { Plan } from './workout';

/** Logs itself once, with an undo right here (the page toast sits behind a full-screen dialog). */
export function PlayerEnd({ date, plan, mins, id, onClose }: { date: ISO; plan: Plan; mins: number; id: string; onClose: () => void }) {
  const [undone, setUndone] = useState(false); const [effort, setEffort] = useState(0);
  return (
    <div className="body-end">
      <h2 className="head">That is the lot</h2>
      <p><span className="head num body-big">{mins}</span> <span className="quiet">{mins === 1 ? 'minute' : 'minutes'}, {plan.name.split(',')[0].toLowerCase()}</span></p>
      <p role="status">{undone ? 'Not logged.' : `Logged to ${long(date)}.`} <button type="button" className="link" onClick={() => { if (undone) put('workouts', { id, date, name: plan.name, mins, kind: plan.kind, ...(effort && { effort: effort as Workout['effort'] }) }); else del('workouts', id); setUndone(!undone); }}>{undone ? 'Log it after all' : 'Undo'}</button></p>
      {!undone && <div className="row wrap"><span className="small" aria-hidden>Effort</span><Seg label="Effort, 1 easy to 5 hard" value={effort} onChange={(v) => { setEffort(v); patch('workouts', id, { effort: v as Workout['effort'] }); }} options={[1, 2, 3, 4, 5].map((v) => ({ v, label: v }))} /><span className="quiet small">1 easy, 5 hard</span></div>}
      <div><button type="button" className="btn main big" autoFocus onClick={onClose}>Done</button></div>
    </div>
  );
}

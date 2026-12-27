import { useState } from 'react';
import { relative, today } from '@/lib/date';
import { act, put, useAll } from '@/store/store';
import { Blank } from '@/ui/kit';
import { extractSteps } from './steps.logic';

export function NoteSteps({ body, title, onDone }: { body: string; title: string; onDone: () => void }) {
  const tasks = useAll('tasks'); const [off, setOff] = useState<Set<string>>(new Set());
  const have = new Set(tasks.filter((t) => !t.done).map((t) => t.title.toLowerCase()));
  const all = extractSteps(body, today()); const fresh = all.filter((s) => !have.has(s.text.toLowerCase()));
  const picked = fresh.filter((s) => !off.has(s.text));
  const add = () => {
    act(`Added ${picked.length} ${picked.length === 1 ? 'task' : 'tasks'}`, () => picked.forEach((s, i) => put('tasks', { title: s.text, date: s.due, pri: 2, order: Date.now() + i, note: `From note: ${title}` })));
    onDone();
  };
  return <section className="notes-found" aria-label="Next steps found">
    <div className="row spread wrap"><h3>Next steps found</h3>{all.length > fresh.length && <p className="fig quiet tiny">{all.length - fresh.length} already on your list</p>}</div>
    {fresh.length ? <>
      <ul className="lines">{fresh.map((s) => <li key={s.text}><label className="notes-step">
        <input type="checkbox" checked={!off.has(s.text)} onChange={() => setOff((o) => { const n = new Set(o); if (!n.delete(s.text)) n.add(s.text); return n; })} />
        <span className="grow">{s.text}</span><span className="quiet small">{s.due ? relative(s.due) : 'No date'}</span>
      </label></li>)}</ul>
      <p className="quiet small">Picked out by rule: list lines, lines starting with a verb, and phrases such as “need to”.</p>
      <button type="button" className="btn main notes-add" disabled={!picked.length} onClick={add}>Add {picked.length} {picked.length === 1 ? 'task' : 'tasks'}</button>
    </> : <Blank>{all.length ? 'Every step in this note is already on your task list.' : 'No actions found. Start a line with a dash or a verb, such as “Send the invoice by Friday”.'}</Blank>}
  </section>;
}

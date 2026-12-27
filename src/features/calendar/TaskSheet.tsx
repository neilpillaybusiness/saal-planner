import { TrashIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { FIRST, LAST, fromHHMM, hhmm, isISO } from '@/lib/date';
import type { Task } from '@/store/schema';
import { act, del, patch } from '@/store/store';
import { Field, Num, Sheet } from '@/ui/kit';
import './calendar.css';

/** Change when a dated task happens. Also the keyboard way to do what dragging does. */
export function TaskSheet({ task, onClose }: { task: Task; onClose: () => void }) {
  const [title, setTitle] = useState(task.title);
  const [date, setDate] = useState(task.date ?? '');
  const [at, setAt] = useState(task.at === undefined ? '' : hhmm(task.at));
  const [mins, setMins] = useState(task.mins);
  const [problem, setProblem] = useState('');

  const save = () => {
    if (!title.trim()) return setProblem('Give the task a name.');
    act(`Saved ${title.trim()}`, () => patch('tasks', task.id, { title: title.trim(), date: isISO(date) ? date : undefined, at: at && isISO(date) ? fromHHMM(at) : undefined, mins }));
    onClose();
  };
  const remove = () => { act(`Deleted ${task.title}`, () => del('tasks', task.id)); onClose(); };

  return (
    <Sheet title="Edit task" onClose={onClose} onSubmit={save} foot={<>
      <button type="button" className="btn danger" onClick={remove}><TrashIcon weight="bold" aria-hidden />Delete</button>
      <button type="submit" className="btn main">Save</button>
    </>}>
      <Field label="What"><input className="input" value={title} onChange={(e) => { setTitle(e.target.value); setProblem(''); }} /></Field>
      {problem && <p className="cal-problem" role="alert">{problem}</p>}
      <div className="cal-pair">
        <Field label="Day"><input type="date" min={FIRST} max={LAST} className="input num" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="At" hint="Leave empty for any time"><input type="time" className="input num" value={at} onChange={(e) => setAt(e.target.value)} /></Field>
      </div>
      <Field label="Minutes it takes"><Num value={mins} min={5} step={5} onChange={setMins} /></Field>
    </Sheet>
  );
}

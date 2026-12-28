import { PencilSimpleIcon, PlusIcon } from '@phosphor-icons/react';
import { useState, type FormEvent } from 'react';
import { short, today } from '@/lib/date';
import { act, patch, put, uid, useAll } from '@/store/store';
import { areaOf } from '@/store/schema';
import { Bar, Num, Sticker } from '@/ui/kit';
import { nextStep, onList, pace, progress, type G } from './goals.logic';

export function GoalItem({ g, onEdit }: { g: G; onEdit: () => void }) {
  const tasks = useAll('tasks'); const area = areaOf(g.area);
  const p = progress(g); const pc = pace(g, today()); const next = nextStep(g);
  const listed = next ? onList(tasks, g.id, next.text) : false;
  const tick = (id: string) => patch('goals', g.id, { steps: g.steps.map((s) => (s.id === id ? { ...s, done: s.done ? undefined : 1 } : s)) });
  return (
    <article className="block goals-item" id={`goal-${g.id}`} aria-labelledby={`goal-${g.id}-title`}>
      <header className="row spread">
        <span className="goals-area fig">{area.name}</span>
        <span className="row">
          {p && <span className="fig quiet small">{Math.round(p.share * 100)}%</span>}
          <button type="button" className="btn icon bare" aria-label={`Edit ${g.title}`} onClick={onEdit}><PencilSimpleIcon size={18} /></button>
        </span>
      </header>
      <div>
        <h3 id={`goal-${g.id}-title`}>{g.title}</h3>
        {(g.due || g.why) && <p className="small quiet">{g.due ? `Due ${short(g.due)}` : ''}{g.due && g.why ? '. ' : ''}{g.why}</p>}
      </div>
      {p && <Bar value={p.share} max={1} label={`${g.title} progress`} />}
      {pc && !g.done && <p className="small goals-pace"><strong>{pc.text}.</strong> <span className="quiet">{pc.how}</span></p>}
      {g.metric && !g.done && <label className="row small wrap goals-now">Now at<Num value={g.metric.now} onChange={(v) => v !== undefined && patch('goals', g.id, { metric: { ...g.metric!, now: v } })} /><span className="quiet">{g.metric.unit}, aiming for {g.metric.to}</span></label>}
      {!!g.steps.length && <ul className="goals-steps">{g.steps.map((s) => <li key={s.id}>
        <Sticker on={!!s.done} size={26} label={s.text} onToggle={() => tick(s.id)} />
        <span className={`grow ${s.done ? 'strike' : ''}`}>{s.text}</span>
        {s.due && !s.done && <span className="tiny quiet fig">{short(s.due)}</span>}
      </li>)}</ul>}
      {!g.done && <AddStep g={g} />}
      <div className="row wrap goals-acts">
        {next && !g.done && <button type="button" className="btn" disabled={listed} onClick={() => act('Put on today’s list', () => void put('tasks', { title: next.text, date: today(), pri: 2, goalId: g.id, order: Date.now() }))}>{listed ? 'Next step is on your list' : 'Put the next step on today’s list'}</button>}
        <button type="button" className="btn bare" onClick={() => act(g.done ? `Reopened ${g.title}` : `Marked ${g.title} done`, () => patch('goals', g.id, { done: g.done ? undefined : 1 }))}>{g.done ? 'Reopen' : 'Mark goal done'}</button>
      </div>
    </article>
  );
}

function AddStep({ g }: { g: G }) {
  const [text, setText] = useState('');
  const add = (e: FormEvent) => {
    e.preventDefault(); const value = text.trim(); if (!value) return;
    patch('goals', g.id, { steps: [...g.steps, { id: uid(), text: value }] }); setText('');
  };
  return (
    <form className="goals-add" onSubmit={add}>
      <input aria-label={`Add the next step to ${g.title}`} placeholder="Add the next step" value={text} onChange={(e) => setText(e.target.value)} enterKeyHint="done" />
      <button type="submit" className="btn icon" aria-label="Add step" disabled={!text.trim()}><PlusIcon size={18} weight="bold" /></button>
    </form>
  );
}

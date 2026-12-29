import { isOn } from '@/lib/sections';
import { useRef, useState } from 'react';
import { useFlip } from '@/ui/motion';
import { phase, fromHHMM, hhmm, FIRST, LAST, add, clock, duration, relative, today, type ISO } from '@/lib/date';
import type { Task } from '@/store/schema';
import { act, del, patch, put, useAll, useSettings } from '@/store/store';
import { Blank, Block, Field, Num, Seg, Sheet, Sticker } from '@/ui/kit';
import { rank } from './brain';

const PRI = { 1: 'Must', 2: 'Should', 3: 'Could' } as const;
export const toggleTask = (t: Task) => patch('tasks', t.id, t.done ? { done: undefined, doneAt: undefined } : { done: 1, doneAt: Date.now() });

export function TaskLine({ t, day, why }: { t: Task; day: ISO; why?: string }) {
  const [edit, setEdit] = useState(false); const { h24 } = useSettings(); const late = !t.done && t.date && t.date < day;
  const meta = [t.at !== undefined && clock(t.at, h24), t.mins && duration(t.mins), late && `from ${relative(t.date!, day).replace('Yesterday', 'yesterday')}`, why].filter(Boolean).join(', ');
  return <li className="task" data-flip={t.id}><Sticker on={!!t.done} slot={t.pri === 1 ? 1 : t.pri === 2 ? 4 : 5} label={`Done: ${t.title}`} onToggle={() => toggleTask(t)} />
    <button type="button" className="grow task-t" onClick={() => setEdit(true)}><span className={t.done ? 'strike' : t.pri === 1 ? 'task-must' : ''}>{t.title}</span>{meta && <small className={late ? 'task-late' : 'quiet'}>{meta}</small>}</button>
    {!t.done && day < LAST && <button type="button" className="btn bare tiny no-print" onClick={() => act(`Moved “${t.title}” to ${relative(add(day, 1)).replace('Tomorrow', 'tomorrow')}`, () => patch('tasks', t.id, { date: add(day, 1), at: undefined }))}>{day === today() && phase() !== 'before' ? 'Tomorrow' : 'Next day'}</button>}
    {edit && <TaskSheet t={t} onClose={() => setEdit(false)} />}</li>;
}

export function TaskSheet({ t, onClose }: { t: Partial<Task>; onClose: () => void }) {
  const [d, setD] = useState<Partial<Task>>({ pri: 2, ...t }); const goals = useAll('goals'); const settings = useSettings(); const up = (p: Partial<Task>) => setD({ ...d, ...p });
  const save = () => { const title = d.title?.trim(); if (!title) return; t.id ? act(`Saved “${title}”`, () => patch('tasks', t.id!, { ...d, title })) : put('tasks', { order: Date.now(), pri: 2, ...d, title } as Task); onClose(); };
  return <Sheet title={t.id ? 'Edit to-do' : 'New to-do'} onClose={onClose} onSubmit={save} foot={<>{t.id ? <button type="button" className="btn bare" onClick={() => { act(`Deleted “${t.title}”`, () => del('tasks', t.id!)); onClose(); }}>Delete</button> : <span />}<button className="btn main" disabled={!d.title?.trim()}>Save to-do</button></>}>
    <Field label="What needs doing"><input className="input" value={d.title ?? ''} autoFocus={!t.id} onChange={(e) => up({ title: e.target.value })} /></Field>
    <div className="field"><span>How much does it matter</span><Seg label="Importance" value={d.pri ?? 2} onChange={(pri) => up({ pri: pri as 1 | 2 | 3 })} options={([1, 2, 3] as const).map((v) => ({ v, label: PRI[v] }))} /></div>
    <Field label="Day" hint="Leave it empty to keep it on the someday list."><input className="input" type="date" min={FIRST} max={LAST} value={d.date ?? ''} onChange={(e) => up({ date: e.target.value || undefined, ...(e.target.value ? {} : { at: undefined }) })} /></Field>
    {d.date && <Field label="Time" hint="Leave it empty for any time that day."><input className="input" type="time" value={d.at === undefined ? '' : hhmm(d.at)} onChange={(e) => up({ at: e.target.value ? fromHHMM(e.target.value) : undefined })} /></Field>}
    <Field label="How long, in minutes" hint="Used to fit it into your day."><Num value={d.mins} min={1} max={600} onChange={(mins) => up({ mins })} /></Field>
    {goals.length > 0 && isOn(settings, 'goals') && <Field label="Part of a goal"><select className="input" value={d.goalId ?? ''} onChange={(e) => up({ goalId: e.target.value || undefined })}><option value="">No goal</option>{goals.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}</select></Field>}
    <Field label="Note"><textarea className="input" value={d.note ?? ''} onChange={(e) => up({ note: e.target.value || undefined })} /></Field>
  </Sheet>;
}

export function TasksWidget({ date }: { date: ISO }) {
  const all = useAll('tasks'); const now = today(); const [some, setSome] = useState(false); const [whys, setWhys] = useState<Map<string, string>>();
  const mine = all.filter((t) => t.date === date || (!t.done && t.date && t.date < date && date === now)); const open = mine.filter((t) => !t.done).sort((a, b) => a.order - b.order); const done = mine.filter((t) => t.done); const someday = all.filter((t) => !t.date && !t.done).sort((a, b) => a.order - b.order);
  const list = useRef<HTMLUListElement>(null);
  const later = useRef<HTMLUListElement>(null);
  useFlip(list, [all, date, now, whys], { scope: date });
  useFlip(later, [all, date, some], { scope: date });
  const sort = () => { const r = rank(open, date); setWhys(new Map(r.map((x) => [x.task.id, x.why]))); act('List sorted by what matters most', () => r.forEach((x, i) => patch('tasks', x.task.id, { order: i }))); };
  return <Block title="To do" aside={<>{mine.length > 0 && <span>{open.length} open</span>}{open.length > 1 && <> <button type="button" className="link" onClick={sort}>Sort my list</button></>}</>}>
    <ul className="lines" ref={list}>{[...open, ...done].map((t) => <TaskLine key={t.id} t={t} day={date} why={t.done ? undefined : whys?.get(t.id)} />)}</ul>
    {someday.length > 0 && <><button type="button" className="link" aria-expanded={some} onClick={() => setSome(!some)}>Someday list ({someday.length})</button>{some && <ul className="lines" ref={later}>{someday.map((t) => <li key={t.id} data-flip={t.id}><span className="grow">{t.title}</span><button type="button" className="btn" onClick={() => patch('tasks', t.id, { date })}>Do it {date === now ? 'today' : 'this day'}</button></li>)}</ul>}</>}
    {!mine.length && !someday.length && <Blank>Three is plenty for one day.</Blank>}
  </Block>;
}

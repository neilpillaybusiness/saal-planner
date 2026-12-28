import { isOn } from '@/lib/sections';
import { ArchiveIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { long, phase, add, spanOf, startOfWeek, today, weekIn, type ISO } from '@/lib/date';
import { useMoney } from '@/lib/money';
import { act, patch, put, useAll, useOne, useSettings } from '@/store/store';
import type { Review as Doc } from '@/store/schema';
import { Blank, Block, Field, Seg } from '@/ui/kit';
import { defaultWeek, moveDate, weekStats, type WeekStats } from './review.logic';

const span = spanOf;
const STEPS = ['What happened', 'Wins and stuck', 'Left over', 'Next week'];

export function Review() {
  const s = useSettings(); const now = today(); const thisStart = startOfWeek(now, s.weekStart);
  const [start, setStart] = useState(() => defaultWeek(thisStart, now));
  const past = useAll('reviews');
  if (phase() === 'before') return <Block title="Your first review"><Blank>It opens at the end of the first week, on {long(weekIn(thisStart).at(-1)!)}. Four short steps: what happened, what went well, what is left, what is next.</Blank></Block>;
  return (
    <div className="cols wide">
      <div>
        <div className="row wrap goals-which"><Seg label="Which week" value={start} onChange={setStart} options={[...(weekIn(add(thisStart, -7)).length ? [{ v: add(thisStart, -7), label: 'Last week' }] : []), { v: thisStart, label: 'This week' }]} /><span className="quiet num">{span(start)}</span></div>
        <Walk key={start} start={start} />
      </div>
      <Block title="Past reviews">
        {!past.length ? <Blank>Saved reviews are listed here, newest first.</Blank> : <div>{[...past].sort((a, b) => (a.week < b.week ? 1 : -1)).map((r) => <details key={r.id} className="goals-past">
          <summary className="num">{span(r.week)}</summary>
          <dl>{([['Wins', r.wins], ['Stuck', r.stuck], ['Dropping', r.drop], ['Next', r.next.join(', ')]] as const).map(([k, v]) => v ? <div key={k}><dt>{k}</dt><dd>{v}</dd></div> : null)}</dl>
        </details>)}</div>}
      </Block>
    </div>
  );
}

function Walk({ start }: { start: ISO }) {
  const events = useAll('events'); const tasks = useAll('tasks'); const habits = useAll('habits'); const checks = useAll('checks');
  const logs = useAll('logs'); const workouts = useAll('workouts'); const tx = useAll('tx');
  const stats = useMemo(() => weekStats({ events, tasks, habits, checks, logs, workouts, tx }, start, today()), [events, tasks, habits, checks, logs, workouts, tx, start]);
  const saved = useOne('reviews', start);
  const [step, setStep] = useState(0);
  const [wins, setWins] = useState(saved?.wins ?? ''); const [stuck, setStuck] = useState(saved?.stuck ?? '');
  const [drop, setDrop] = useState(saved?.drop ?? ''); const [next, setNext] = useState<string[]>([0, 1, 2].map((i) => saved?.next[i] ?? ''));
  const [list, setList] = useState(true); const [finished, setFinished] = useState(false);
  const save = () => {
    const doc: Omit<Doc, 'u'> = { id: start, week: start, wins: wins.trim() || undefined, stuck: stuck.trim() || undefined, drop: drop.trim() || undefined, next: next.map((x) => x.trim()).filter(Boolean) };
    act('Saved the review', () => {
      put('reviews', doc);
      if (list) doc.next.forEach((title, i) => { if (!tasks.some((t) => !t.done && t.title === title)) put('tasks', { title, date: moveDate(start, today()), pri: 1, order: Date.now() + i }); });
    });
    setFinished(true);
  };
  if (finished) return <Block title="Saved"><Blank action={<button type="button" className="btn" onClick={() => { setFinished(false); setStep(0); }}>Go through it again</button>}>The review for {span(start)} is saved. It is listed under past reviews.</Blank></Block>;
  return (
    <Block title={STEPS[step]} aside={`Step ${step + 1} of 4`}>
      <ol className="goals-progress" aria-hidden>{STEPS.map((name, i) => <li key={name} data-s={i < step ? 'past' : i === step ? 'now' : undefined} />)}</ol>
      {step === 0 && <Numbers stats={stats} />}
      {step === 1 && <div className="stack">
        <Field label="What went well"><textarea className="input" value={wins} onChange={(e) => setWins(e.target.value)} /></Field>
        <Field label="What got stuck"><textarea className="input" value={stuck} onChange={(e) => setStuck(e.target.value)} /></Field>
      </div>}
      {step === 2 && (stats.tasksOpen.length ? <>
        <ul className="goals-open">{stats.tasksOpen.map((t) => <li key={t.id}>{t.title}</li>)}</ul>
        <div className="row wrap goals-left">
          <button type="button" className="btn main" onClick={() => act(`Moved ${stats.tasksOpen.length} to next week`, () => stats.tasksOpen.forEach((t) => patch('tasks', t.id, { date: moveDate(start, today()) })))}>Move to next week</button>
          <button type="button" className="btn" onClick={() => act(`Took the date off ${stats.tasksOpen.length}`, () => stats.tasksOpen.forEach((t) => patch('tasks', t.id, { date: undefined })))}>Drop from the week</button>
        </div>
        <p className="tiny quiet">Dropping keeps the task and takes its date off.</p>
      </> : <Blank>Nothing with a date in that week is waiting.</Blank>)}
      {step === 3 && <div className="stack">
        <Field label="Something to drop"><input className="input" value={drop} onChange={(e) => setDrop(e.target.value)} /></Field>
        {next.map((v, i) => <Field key={i} label={['First thing for next week', 'Second', 'Third'][i]}><input className="input" value={v} onChange={(e) => setNext(next.map((x, j) => (j === i ? e.target.value : x)))} /></Field>)}
        <label className="row goals-check"><input type="checkbox" checked={list} onChange={(e) => setList(e.target.checked)} />Put these on next week’s task list</label>
      </div>}
      <div className="row spread goals-walk">
        <button type="button" className="btn bare" disabled={!step} onClick={() => setStep(step - 1)}>Back</button>
        {step < 3 ? <button type="button" className="btn main" onClick={() => setStep(step + 1)}>Next step</button> : <button type="button" className="btn main" onClick={save}>Save review</button>}
      </div>
    </Block>
  );
}

function Numbers({ stats: x }: { stats: WeekStats }) {
  const money = useMoney(); const s = useSettings(); const body = isOn(s, 'body');
  const rows: [string, string, string][] = [
    ['Events', String(x.events), 'on the calendar'],
    ['Tasks done', String(x.tasksDone), x.tasksOpen.length ? `${x.tasksOpen.length} still open` : 'nothing left open'],
    ...(isOn(s, 'habits') ? [['Habits', x.habits.due ? `${x.habits.done} of ${x.habits.due}` : '0', x.habits.due ? 'due days ticked' : 'none were due'] as [string, string, string]] : []),
    ...(body ? [['Sleep', x.sleep ? `${x.sleep.hours.toFixed(1)} h` : 'No entries', x.sleep ? `average of ${x.sleep.nights} ${x.sleep.nights === 1 ? 'night' : 'nights'}` : 'log it on the Body page'],
    ['Workouts', String(x.workouts.n), `${x.workouts.mins} minutes`]] as [string, string, string][] : []),
    ...(x.spent !== undefined && isOn(s, 'money') ? [['Spent', money(x.spent), 'from your expenses'] as [string, string, string]] : []),
  ];
  return <dl className="goals-numbers">{rows.map(([k, v, note]) => <div key={k}><dt>{k}</dt><dd className={`head num ${v.startsWith('No ') ? 'goals-none' : ''}`}>{v}</dd><dd className="tiny quiet">{note}</dd></div>)}</dl>;
}

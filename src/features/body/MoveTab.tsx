import { CheckIcon } from '@phosphor-icons/react/dist/csr/Check';
import { useState, type FormEvent } from 'react';
import { add, inYear, range, short, spanOf, startOfWeek, today, weekIn, type ISO } from '@/lib/date';
import type { Workout } from '@/store/schema';
import { useAll, useLogs, useSettings } from '@/store/store';
import { Blank, Block, Chip, Field, Num, Seg } from '@/ui/kit';
import { Builder } from './Builder';
import { MoveLibrary } from './MoveLibrary';
import { KINDS, kindName, logWorkout, Steps, WorkoutList } from './MoveParts';
import { Columns } from './Columns';
import { SetsBlock } from './SetsBlock';
import { Weight } from './Weight';

function LogForm({ date }: { date: ISO }) {
  const [kind, setKind] = useState<Workout['kind']>('walk'); const [mins, setMins] = useState<number | undefined>(30);
  const [effort, setEffort] = useState<Workout['effort']>(); const [note, setNote] = useState(''); const [error, setError] = useState(false);
  const submit = (e: FormEvent) => {
    e.preventDefault(); if (!mins || mins <= 0) return setError(true);
    logWorkout({ date, kind, name: kindName(kind), mins: Math.round(mins), ...(effort && { effort }), ...(note.trim() && { note: note.trim() }) }); setNote(''); setEffort(undefined); setError(false);
  };
  return (
    <form className="stack" onSubmit={submit} noValidate>
      <div className="row wrap" role="group" aria-label="Kind of movement">{KINDS.map((k) => <Chip key={k.v} on={k.v === kind} onClick={() => setKind(k.v)}>{k.label}</Chip>)}</div>
      <div className="body-form">
        <Field label="Minutes" hint={error ? <span role="alert">Enter how many minutes you moved.</span> : undefined}><Num value={mins} min={1} onChange={setMins} /></Field>
        <Field label="Note (optional)"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      </div>
      <div className="row wrap"><span className="small" aria-hidden>Effort</span><Seg label="Effort, 1 easy to 5 hard" value={effort ?? 0} onChange={(v) => setEffort(v as Workout['effort'])} options={[1, 2, 3, 4, 5].map((v) => ({ v, label: v }))} /><span className="quiet small">1 easy, 5 hard</span></div>
      <div><button type="submit" className="btn main">Log it</button></div>
    </form>
  );
}

function Week({ date }: { date: ISO }) {
  const s = useSettings(); const all = useAll('workouts');
  const first = startOfWeek(date, s.weekStart); const week = weekIn(first);
  const count = all.filter((w) => week.includes(w.date)).length; const moved = new Set(all.map((w) => w.date));
  const grid = range(add(first, -77), 84); const days = grid.filter((d) => moved.has(d)).length;
  return (
    <Block title="This week" aside={spanOf(first)}>
      <div className="stack">
        <p><span className="head num body-huge">{count}</span> <span className="fig quiet">of {s.targets.workouts} workouts</span></p>
        <ul className="body-week">{week.map((d) => <li key={d} className="tiny fig"><i className={`${moved.has(d) ? 'on' : ''} ${d === today() ? 'today' : ''}`} aria-hidden>{moved.has(d) && <CheckIcon size={15} weight="bold" />}</i><span aria-hidden>{short(d).slice(0, 1)}</span><span className="sr">{short(d)}: {moved.has(d) ? 'moved' : 'nothing logged'}</span></li>)}</ul>
        <div className="stack body-rule"><h3>Last 12 weeks</h3><div className="body-weeks" role="img" aria-label={`Days moved in the last 12 weeks: ${days}.`}>{grid.map((d) => !inYear(d) ? <i key={d} className="none" /> : <i key={d} title={short(d)} className={`${moved.has(d) ? 'on' : ''} ${d > today() ? 'future' : ''} ${d === today() ? 'today' : ''}`} />)}</div><p className="quiet small">{days ? `Moved on ${days} days. One column per week.` : 'Filled dots appear for days you log.'}</p></div>
      </div>
    </Block>
  );
}

export function MoveTab({ date }: { date: ISO }) {
  const s = useSettings(); const steps = useLogs('steps'); const logged = useAll('workouts').some((w) => w.date === date);
  const days = range(add(date, -13), 14).filter(inYear); const any = days.some((d) => steps.get(d)?.n);
  return (
    <>
      <div className="cols two body-cols">
        <div>
          <Block title="Log movement"><div className="stack">{!logged && <p className="quiet small">Nothing logged for this day yet.</p>}<WorkoutList date={date} /><LogForm date={date} /></div></Block>
          <SetsBlock date={date} />
          <Block title="Steps"><div className="stack"><Steps date={date} />{any ? <><Columns days={days} selected={date} target={s.targets.steps} value={(d) => steps.get(d)?.n ?? 0} label={`Steps over 14 days, target ${s.targets.steps}.`} /><p className="quiet small">Last 14 days. The dashed line is {s.targets.steps.toLocaleString()} steps.</p></> : <Blank>Type the number from your phone or watch into the big figure. Two weeks of columns build up here.</Blank>}</div></Block>
        </div>
        <div><Week date={date} /><Weight date={date} /></div>
      </div>
      <Builder date={date} />
      <MoveLibrary />
    </>
  );
}

import { useState } from 'react';
import { short, type ISO } from '@/lib/date';
import type { Workout, WSet } from '@/store/schema';
import { act, del, patch, put, useAll, useSettings } from '@/store/store';
import { Blank, Block } from '@/ui/kit';
import { bests, isBest, lastTime, readSets, setWords } from './sets';
import { weightOut, weightUnit } from './units';

/** Lifting, written the way people write it. Shows what was done last time, so the next set is an easy decision. */
export function SetsBlock({ date }: { date: ISO }) {
  const { units } = useSettings(); const all = useAll('workouts'); const [text, setText] = useState(''); const [bad, setBad] = useState(false); const w = all.find((x) => x.date === date && x.sets?.length); const kg = (n: number) => `${weightOut(n, units)} ${weightUnit(units)}`; const got = text.trim() ? readSets(text, units) : null; const last = got && lastTime(all, got.ex, date); const top = bests(all);
  const groups = new Map<string, WSet[]>(); for (const s of w?.sets ?? []) groups.set(s.ex, [...(groups.get(s.ex) ?? []), s]);
  const save = () => { if (!got) { setBad(true); return; } act(`${got.ex}: ${setWords(got.sets, kg)}`, () => { const sets = [...(w?.sets ?? []), ...got.sets]; const mins = Math.max(w?.mins ?? 0, Math.min(120, Math.max(10, sets.length * 3))); w ? patch('workouts', w.id, { sets, mins }) : put('workouts', { date, name: 'Weights', mins, kind: 'strength', sets }); }); setText(''); setBad(false); };
  const drop = (x: Workout, ex: string) => act(`Deleted ${ex}`, () => { const sets = x.sets!.filter((s) => s.ex !== ex); sets.length ? patch('workouts', x.id, { sets }) : del('workouts', x.id); });
  return <Block title="Weights"><div className="stack">
    <form className="stack" onSubmit={(e) => { e.preventDefault(); save(); }}><div className="row"><input className="input" aria-label="Type a set" placeholder={units === 'imperial' ? 'bench 135 x 5' : 'bench 60 x 5'} value={text} autoComplete="off" onChange={(e) => { setText(e.target.value); setBad(false); }} /><button className="btn main">Log</button></div>
      <p className="small" aria-live="polite">{bad ? <b>Write the exercise, the weight and the repetitions, such as “squat 80 3x5”.</b> : got ? <><b>{got.ex}</b>, {setWords(got.sets, kg)}. <span className="quiet">{last ? `Last time, ${short(last.date)}: ${setWords(last.sets, kg)}.` : 'First time you log this.'}</span></> : <span className="quiet">Also works: squat 80kg 3x5, 3x12 push-ups, bench 60 x 5, 5, 4.</span>}</p></form>
    {groups.size > 0 && <ul className="lines">{[...groups].map(([ex, s]) => { const prev = lastTime(all, ex, date); const record = s.find((x) => isBest(all, x, date)); return <li key={ex}><span className="grow body-own"><b>{ex}</b><span className="small body-block">{setWords(s, kg)}</span><span className="quiet tiny body-block">{prev ? `last time ${setWords(prev.sets, kg)}` : 'first time'}{record && <b className="body-pb"> New best</b>}</span></span><button type="button" className="btn bare" onClick={() => drop(w!, ex)}>Delete</button></li>; })}</ul>}
    {top.length > 0 ? <div className="stack body-rule"><h3>Personal bests</h3><ul className="lines">{top.slice(0, 8).map((b) => <li key={b.ex}><span className="grow">{b.ex}</span><b>{setWords([b.set], kg)}</b><span className="quiet small">{short(b.date)}</span></li>)}</ul></div> : !w && <Blank>Your best set for each exercise builds up here.</Blank>}
  </div></Block>;
}

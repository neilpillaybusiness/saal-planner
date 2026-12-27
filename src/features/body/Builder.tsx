import { useState } from 'react';
import { dayOfYear, type ISO } from '@/lib/date';
import { say } from '@/store/store';
import { Blank, Block, Chip, Seg } from '@/ui/kit';
import { moveOf, type Focus, type Gear, type Joint, type Level } from './moves';
import { build, READY, swapFor, type Item, type Options, type Plan } from './workout';
import { WorkoutPlayer } from './WorkoutPlayer';

const FOCUS: { v: Focus; label: string }[] = [{ v: 'full', label: 'Full body' }, { v: 'legs', label: 'Legs' }, { v: 'push', label: 'Push' }, { v: 'core', label: 'Core' }, { v: 'gentle', label: 'Gentle' }, { v: 'cardio', label: 'Cardio' }];
const JOINTS: Joint[] = ['knees', 'wrists', 'back'];
const PREFS = 'saal-body-build';
const readPrefs = (): Omit<Options, 'seed'> => {
  const base = { minutes: 15, focus: 'full' as Focus, gear: 'none' as Gear, level: 1 as Level, protect: [] as Joint[] };
  try { return { ...base, ...JSON.parse(localStorage.getItem(PREFS) ?? '{}') }; } catch { return base; }
};
export const doseText = (i: Item) => `${i.sets} × ${i.reps ? `${i.reps} reps` : `${i.secs}s`}${moveOf(i.id).each ? ' each side' : ''}`;

export function Builder({ date }: { date: ISO }) {
  const [o, setO] = useState<Options>(() => ({ ...readPrefs(), seed: dayOfYear(date) })); // a different workout each day, ready before anything is pressed
  const [plan, setPlan] = useState<Plan | undefined>(() => build(o)); const [playing, setPlaying] = useState(false);
  const make = (next: Options) => { setO(next); setPlan(build(next)); localStorage.setItem(PREFS, JSON.stringify({ ...next, seed: undefined })); };
  const set = (p: Partial<Options>) => { const next = { ...o, ...p }; if (plan) make(next); else setO(next); };
  const swap = (i: number) => { const item = swapFor(plan!, i, { ...o, seed: o.seed + i }); if (!item) say('No other safe move fits those settings'); else setPlan({ ...plan!, items: plan!.items.map((x, k) => (k === i ? item : x)) }); };
  return (
    <Block title="Build me a workout">
      <div className="cols two body-cols">
        <div className="body-options">
          <fieldset><legend>Minutes</legend><Seg label="Minutes" value={o.minutes} onChange={(minutes) => set({ minutes })} options={[5, 10, 15, 20, 30, 45].map((v) => ({ v, label: v }))} /></fieldset>
          <fieldset><legend>Focus</legend><div className="row wrap">{FOCUS.map((f) => <Chip key={f.v} on={o.focus === f.v} onClick={() => set({ focus: f.v })}>{f.label}</Chip>)}</div></fieldset>
          <fieldset><legend>Gear</legend><Seg label="Gear" value={o.gear} onChange={(gear) => set({ gear })} options={[{ v: 'none', label: 'None' }, { v: 'dumbbells', label: 'Dumbbells' }, { v: 'band', label: 'Band' }]} /></fieldset>
          <fieldset><legend>Level</legend><Seg label="Level" value={o.level} onChange={(level) => set({ level })} options={[{ v: 1, label: 'New to it' }, { v: 2, label: 'Regular' }, { v: 3, label: 'Seasoned' }]} /></fieldset>
          <fieldset><legend>Go easy on</legend><div className="row wrap">{JOINTS.map((j) => <Chip key={j} on={o.protect.includes(j)} onClick={() => set({ protect: o.protect.includes(j) ? o.protect.filter((x) => x !== j) : [...o.protect, j] })}>{j[0].toUpperCase() + j.slice(1)}</Chip>)}</div></fieldset>
          <div className="row wrap"><button type="button" className="btn big" onClick={() => make({ ...o, seed: plan ? o.seed + 1 : o.seed })}>{plan ? 'Give me another' : 'Build it'}</button></div>
        </div>
        <div aria-live="polite">
          {!plan ? <Blank>Pick your time and focus, then build. You get a list you can follow along with, move by move.</Blank> : (
            <div className="stack">
              <div className="row wrap spread"><h3>{plan.name}</h3><button type="button" className="btn main" onClick={() => setPlaying(true)}>Start follow-along</button></div>
              <ol className="lines body-plan">{plan.items.map((i, n) => <li key={`${i.id}-${n}`}><span className="grow">{moveOf(i.id).name}<span className="quiet tiny body-block">{[i.block === 'warm' ? 'Warm up' : i.block === 'cool' ? 'Cool down' : `rest ${i.rest}s`, moveOf(i.id).needs && `needs ${moveOf(i.id).needs}`].filter(Boolean).join(', ')}</span></span><b className="num">{doseText(i)}</b><button type="button" className="btn bare" aria-label={`Swap ${moveOf(i.id).name}`} onClick={() => swap(n)}>Swap</button></li>)}</ol>
              <p className="quiet small">About {Math.round(plan.secs / 60)} minutes: each set, its rest and {READY} seconds to get ready.</p>
              {plan.left.length > 0 && <p className="small">Left out to go easy on your {o.protect.join(' and ')}: {plan.left.map((l) => moveOf(l.id).name.toLowerCase()).join(', ')}.</p>}
              <p className="quiet tiny">General guidance, not medical advice. Stop if something hurts.</p>
            </div>
          )}
        </div>
      </div>
      {playing && plan && <WorkoutPlayer plan={plan} gear={o.gear} date={date} onClose={() => setPlaying(false)} />}
    </Block>
  );
}

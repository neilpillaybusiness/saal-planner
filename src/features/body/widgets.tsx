import { SLOTS } from './food';
import { PlusIcon } from '@phosphor-icons/react/dist/csr/Plus';
import { diff, long, range, short, startOfWeek, today, type ISO } from '@/lib/date';
import { href } from '@/lib/route';
import { act, put, useAll, useSettings } from '@/store/store';
import { Block } from '@/ui/kit';
import { AddMeal } from './AddMeal';
import { nextRange, PHASES, phaseOn } from './cycle';
import { PhaseBar } from './CyclePhases';
import { FoodTotals, mealsOn } from './MealList';
import { logWorkout, Steps, WorkoutList } from './MoveParts';
import { SleepEditor } from './SleepEditor';
import { WaterControls } from './water';
import './body.css';

const more = (tab: string, text: string) => <a className="link" href={href('body', tab)}>{text}</a>;

export function WaterWidget({ date }: { date: ISO }) {
  return <Block title="Water" aside={more('water-food', 'History')}><WaterControls date={date} /></Block>;
}
export function SleepWidget({ date }: { date: ISO }) {
  return <Block title="Sleep" aside={more('sleep', 'Last 14 nights')}><SleepEditor date={date} week /></Block>;
}
export function FoodWidget({ date }: { date: ISO }) {
  const meals = mealsOn(useAll('meals'), date);
  return (
    <Block title="Food" aside={more('water-food', 'Ideas and edits')}>
      <div className="stack"><AddMeal date={date} />
        {meals.length ? <><ul className="lines">{meals.map((m) => <li key={m.id}><span className="grow body-own">{m.name}{(m.kcal !== undefined || m.p !== undefined) && <span className="body-block fig quiet tiny">{[m.kcal !== undefined && `${m.kcal} kcal`, m.p !== undefined && `${m.p} g protein`].filter(Boolean).join(', ')}</span>}</span><span className="fig quiet tiny">{SLOTS.find((x) => x.v === m.slot)?.label ?? m.slot}</span></li>)}</ul><FoodTotals meals={meals} /></> : <p className="quiet small">Nothing yet. Type what you ate; the name is enough.</p>}
      </div>
    </Block>
  );
}
export function MoveWidget({ date }: { date: ISO }) {
  const s = useSettings(); const all = useAll('workouts');
  const week = range(startOfWeek(date, s.weekStart), 7); const count = all.filter((w) => week.includes(w.date)).length; const goal = s.targets.workouts;
  return (
    <Block title="Movement" aside={more('move', 'Build a workout')}>
      <div className="stack">
        <div className="row wrap">
          <span className="body-dots" aria-hidden>{Array.from({ length: Math.min(goal, 14) }, (_, i) => <i key={i} className={i < count ? 'on' : ''} />)}</span>
          <span className="fig quiet small">{count} of {goal} workouts this week</span>
        </div>
        <WorkoutList date={date} />
        <div className="row wrap body-tight">
          {([['Walk', 'walk'], ['Strength', 'strength']] as const).map(([name, kind]) => <button key={kind} type="button" className="btn" onClick={() => logWorkout({ date, name, mins: 30, kind })}><PlusIcon weight="bold" aria-hidden />{name} 30 min</button>)}
        </div>
        <div className="body-rule"><Steps date={date} /></div>
      </div>
    </Block>
  );
}
/** Nothing at all unless cycle tracking is turned on. */
export function CycleWidget({ date }: { date: ISO }) {
  const s = useSettings(); const cycles = useAll('cycles');
  if (!s.cycle?.on) return null;
  const info = phaseOn(date, cycles, s); const next = nextRange(cycles, s);
  const started = cycles.some((c) => Math.abs(diff(c.start, date)) < 10);
  return (
    <Block title="Cycle" aside={more('cycle', 'Details')}>
      <div className="stack">
        {info ? <>
          <div className="body-dayrow">
            <p className="body-daynum"><span className="head num body-huge">{info.day}</span><span className="fig quiet tiny">day</span></p>
            {next && <p><span className="body-block fig quiet tiny">{next.to < today() ? 'Next period was due around' : 'Next period between'}</span><strong>{next.to < today() ? long(next.mid) : `${short(next.from)} and ${short(next.to)}`}</strong></p>}
          </div>
          <p><strong>{PHASES[info.phase].name}</strong>{info.predicted ? <span className="quiet"> (estimate)</span> : ''}</p>
          <PhaseBar date={date} info={info} cycles={cycles} settings={s} />
        </> : <p className="quiet">Log the first day of a period to see where you are.</p>}
        <div><button type="button" className="btn" disabled={started} onClick={() => act('Logged period start', () => { put('cycles', { start: date }); })}>Period started {date === today() ? 'today' : short(date)}</button></div>
      </div>
    </Block>
  );
}

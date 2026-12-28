import { DotsThreeIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { add, inYear, range, short, today, type ISO } from '@/lib/date';
import { href } from '@/lib/route';
import { useAll } from '@/store/store';
import type { Habit } from '@/store/schema';
import { Blank, Block, Sticker } from '@/ui/kit';
import { mark } from './actions';
import { checkMap, counts, isDue, isWeekly, key, sortHabits, weekCount, type Checks } from './habits.logic';
import './habits.css';

/** Every habit due on `date`, one line each. Used on the Today page. */
export function HabitsWidget({ date }: { date: ISO }) {
  const habits = useAll('habits'); const list = useAll('checks');
  const checks = useMemo(() => checkMap(list), [list]);
  const active = sortHabits(habits.filter((h) => !h.archived));
  const due = active.filter((h) => isDue(h, date) || checks.has(key(h.id, date)));
  const got = due.filter((h) => counts(checks.get(key(h.id, date)))).length;
  return (
    <Block title="Habits" aside={<a className="link" href={href('habits')}>{due.length ? `${got} of ${due.length}, see month` : 'See month'}</a>}>
      {due.length ? <ul className="lines habits-today">{due.map((h) => <Line key={h.id} h={h} date={date} checks={checks} />)}</ul>
        : <Blank action={<a className="btn" href={href('habits')}>{active.length ? 'Open habits' : 'Pick a first habit'}</a>}>{active.length ? 'Nothing is due on this day.' : 'Small things you want to do often go here, with a sticker for each day.'}</Blank>}
    </Block>
  );
}

function Line({ h, date, checks }: { h: Habit; date: ISO; checks: Checks }) {
  const [open, setOpen] = useState(false);
  const state = checks.get(key(h.id, date));
  const week = range(add(date, -6), 7).filter(inYear);
  const n = week.filter((d) => counts(checks.get(key(h.id, d)))).length;
  const future = date > today();
  const set = (s: typeof state) => { mark(h.id, date, s); setOpen(false); };
  const hint = state === 'skip' ? 'Skipped for this day' : state === 'tiny' ? `Tiny version done${h.tiny ? `: ${h.tiny}` : ''}` : isWeekly(h) ? `${weekCount(h, checks, date)} of ${h.per} in 7 days${h.tiny ? `. Tiny: ${h.tiny}` : ''}` : h.tiny ? `Tiny: ${h.tiny}` : '';
  return (
    <li className="habits-line">
      <fieldset className="habits-tick" disabled={future}><Sticker on={state === 'done'} half={state === 'tiny'} size={32} label={`${h.name}, ${short(date)}${state === 'tiny' ? ', tiny version done' : ''}`} onToggle={() => set(counts(state) ? undefined : 'done')} /></fieldset>
      <span className="habits-text"><span className="habits-name">{h.name}</span>{hint && <small className="quiet">{hint}</small>}</span>
      <span className="habits-week" role="img" aria-label={`Done on ${n} of the last 7 days`}>{week.map((d) => <i key={d} data-s={checks.get(key(h.id, d)) ?? ''} title={short(d)} />)}</span>
      <button type="button" className="btn icon bare" aria-label={`Other options for ${h.name}`} aria-expanded={open} onClick={() => setOpen(!open)} disabled={future}><DotsThreeIcon size={20} weight="bold" /></button>
      {open && <span className="habits-more">
        <button type="button" className="chip" aria-pressed={state === 'tiny'} onClick={() => set(state === 'tiny' ? undefined : 'tiny')}>Tiny version</button>
        <button type="button" className="chip" aria-pressed={state === 'skip'} onClick={() => set(state === 'skip' ? undefined : 'skip')}>Skip this day</button>
      </span>}
    </li>
  );
}

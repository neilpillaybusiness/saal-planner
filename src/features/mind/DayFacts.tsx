import { isOn } from '@/lib/sections';
import { useMemo } from 'react';
import { duration, type ISO } from '@/lib/date';
import { occurrences } from '@/lib/recur';
import { useAll, useLog, useSettings } from '@/store/store';
import { sleepHours } from './patterns.logic';

export function DayFacts({ date }: { date: ISO }) {
  const s = useSettings(); const night = useLog(date, 'sleep'); const sleep = isOn(s, 'body') ? night : undefined; const events = useAll('events'); const checks = useAll('checks'); const habits = useAll('habits');
  const occ = useMemo(() => occurrences(events, date, date), [events, date]);
  const done = checks.filter((c) => isOn(s, 'habits') && c.date === date && c.state !== 'skip').map((c) => habits.find((h) => h.id === c.habitId)?.name).filter(Boolean);
  if (!sleep && !occ.length && !done.length) return null;
  const list = (a: string[]) => `${a.slice(0, 3).join(', ')}${a.length > 3 ? ` and ${a.length - 3} more` : ''}`;
  return <dl className="mind-facts">
    {sleep && <div><dt>Sleep</dt><dd className="head num mind-fact-big">{duration(Math.round(sleepHours(sleep) * 60))}</dd></div>}
    {occ.length > 0 && <div><dt>On the calendar</dt><dd>{list(occ.map((o) => o.ev.title))}</dd></div>}
    {done.length > 0 && <div><dt>Habits done</dt><dd>{list(done as string[])}</dd></div>}
  </dl>;
}

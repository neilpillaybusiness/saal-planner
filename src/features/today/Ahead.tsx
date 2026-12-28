import { useMemo } from 'react';
import { holidays } from '@/data/holidays';
import { add, diff, LAST, short, type ISO } from '@/lib/date';
import { occurrences } from '@/lib/recur';
import { href } from '@/lib/route';
import { isOn } from '@/lib/sections';
import { useAll, useSettings } from '@/store/store';
import { Blank, Block } from '@/ui/kit';

/** What is coming that is not part of an ordinary week: one-off plans, yearly dates, goals due, public holidays. */
export function AheadWidget({ date }: { date: ISO }) {
  const s = useSettings(); const events = useAll('events'); const goals = useAll('goals');
  const list = useMemo(() => {
    const from = add(date, 1); if (from > LAST) return [];
    const plans = occurrences(events.filter((e) => !e.repeat || e.repeat.freq === 'year'), from, LAST).filter((o) => o.date >= from).map((o) => ({ d: o.date, t: o.ev.title, sub: o.end > o.date ? `${diff(o.end, o.date) + 1} days` : '', to: href('calendar', 'day', o.date) }));
    const due = (isOn(s, 'goals') ? goals : []).filter((g) => !g.done && g.due && g.due >= from).map((g) => ({ d: g.due!, t: g.title, sub: 'goal due', to: href('goals') }));
    const hol = [...holidays(s.holidays)].filter(([d]) => d >= from && d <= add(from, 45)).map(([d, t]) => ({ d, t, sub: 'holiday', to: href('calendar', 'day', d) }));
    return [...plans, ...due, ...hol].sort((a, b) => (a.d < b.d ? -1 : 1)).slice(0, 6);
  }, [date, events, goals, s]);
  return <Block title="Dates ahead" aside={<a href={href('calendar', 'list')}>All dates</a>}>{list.length ? <ul className="lines ahead">{list.map((x) => { const n = diff(x.d, date); return <li key={x.d + x.t}><a href={x.to}><span className="ahead-n"><b className="head num">{n}</b><small className="quiet">{n === 1 ? 'day' : 'days'}</small></span><span className="grow"><b>{x.t}</b><small className="quiet">{short(x.d)}{x.sub && `, ${x.sub}`}</small></span></a></li>; })}</ul> : <Blank>Birthdays, trips and deadlines count down here once they are on the calendar.</Blank>}</Block>;
}

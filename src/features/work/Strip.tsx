import { day3, dom, dow, long, mon3, month, short, type ISO } from '@/lib/date';
import type { Content } from '@/store/schema';
import { GOALS, STAGES, strip } from './work.logic';

export function Strip({ items, from, onOpen }: { items: Content[]; from: ISO; onOpen: (c: Content | { date: ISO }) => void }) {
  const { days, gap, planned } = strip(items, from);
  return <>
    <ol className="work-strip">{days.map((d, i) => <li key={d.date} className={i === 0 ? 'now' : ''}>
      <button type="button" className="work-daynum fig" title={`Add a post on ${long(d.date)}`} onClick={() => onOpen({ date: d.date })}>
        {i < 7 && <span>{day3(dow(d.date))} </span>}{dom(d.date)}{(i === 0 || dom(d.date) === 1) && <span> {mon3(month(d.date))}</span>}
      </button>
      {d.items.map((c) => {
        const goal = GOALS.find((g) => g.id === c.goal);
        const stage = STAGES.find((s) => s.id === c.stage)!.name;
        return <button type="button" key={c.id} className="work-post" onClick={() => onOpen(c)} aria-label={`${c.title}, ${stage}${goal ? `, ${goal.name}` : ''}, ${long(d.date)}`}>
          {goal && <i className={`dot work-g-${goal.id}`} />}<span className="work-post-title">{c.title}</span><span className="work-post-mark fig" aria-hidden="true">{(goal?.name ?? c.title).slice(0, 1)}</span>
        </button>;
      })}
    </li>)}</ol>
    <p className="quiet small work-gap">{planned === 0 ? 'Nothing is dated in these four weeks. Tap a day to plan a post.'
      : gap.days <= 1 ? `${planned} planned, with no gap longer than a day.`
        : `${planned} planned. Longest gap: ${gap.days} days, ${short(gap.from)} to ${short(gap.to)}.`}</p>
    <p className="work-key quiet tiny">{GOALS.map((g) => <span key={g.id}><i className={`dot work-g-${g.id}`} />{g.name} ({g.name[0]})</span>)}</p>
  </>;
}

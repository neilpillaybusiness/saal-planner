import { CalendarBlankIcon, CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { addMonths, FIRST, day3, daysInMonth, dow, long, make, month, MONTHS, today, year, type ISO } from '@/lib/date';
import { href } from '@/lib/route';
import { useLogs, useSettings } from '@/store/store';
import { Blank, Block } from '@/ui/kit';
import { hasWriting, onThisDay, preview, search } from './journal.logic';

export function JournalBrowse({ date }: { date: ISO }) {
  const entries = useLogs('journal'); const [at, setAt] = useState(date); const [q, setQ] = useState('');
  const { weekStart } = useSettings(); const y = year(at); const m = month(at); const now = today();
  const days = Array.from({ length: daysInMonth(y, m) }, (_, i) => make(y, m, i + 1));
  const written = days.filter((d) => hasWriting(entries.get(d))).length;
  const hits = search(entries, q); const back = onThisDay(entries, date);
  return <>
    <Block title={`${MONTHS[m - 1]} ${y}`} aside={<div className="row">
      <button type="button" className="btn icon bare" aria-label="Previous month" disabled={at.slice(0, 7) <= FIRST.slice(0, 7)} onClick={() => setAt(addMonths(at, -1))}><CaretLeftIcon weight="bold" /></button>
      <button type="button" className="btn icon bare" aria-label="Next month" disabled={at.slice(0, 7) >= now.slice(0, 7)} onClick={() => setAt(addMonths(at, 1))}><CaretRightIcon weight="bold" /></button>
    </div>}>
      <div className="mind-strip mind-dow fig" aria-hidden>{Array.from({ length: 7 }, (_, i) => <span key={i}>{day3((weekStart + i) % 7).charAt(0)}</span>)}</div>
      <ol className="mind-strip">{days.map((d, i) => {
        const w = hasWriting(entries.get(d));
        return <li key={d} style={i ? undefined : { gridColumnStart: ((dow(d) - weekStart + 7) % 7) + 1 }}>{d > now ? <span className="num quiet">{Number(d.slice(8))}</span>
          : <a className="num" href={href('journal', d)} data-written={w || undefined} aria-current={d === date ? 'date' : undefined} aria-label={`${long(d)}${w ? ', written' : ''}`}>{Number(d.slice(8))}</a>}</li>;
      })}</ol>
      <p className="quiet small">{written ? `Lit days have writing: ${written} this month.` : 'Days you write on light up here.'}</p>
    </Block>
    <Block title="Find in your journal">
      <label><span className="sr">Search all entries</span><input className="input" type="search" value={q} placeholder="A word or a name" onChange={(e) => setQ(e.target.value)} /></label>
      {q.trim().length >= 2 && (hits.length ? <ul className="lines">{hits.map((h) => <li key={h.date}><a className="mind-hit" href={href('journal', h.date)}><b>{long(h.date)} {year(h.date)}</b><span className="quiet small">{h.snippet}</span></a></li>)}</ul>
        : <Blank>No entry mentions “{q.trim()}”. Try a shorter word.</Blank>)}
    </Block>
    <Block title="On this day">
      {back.length ? <ul className="lines">{back.map((b) => <li key={b.date}><a className="mind-hit" href={href('journal', b.date)}><b>{b.label}</b><span className="quiet small mind-clamp">{preview(entries.get(b.date)!)}</span></a></li>)}</ul>
        : <Blank>Entries from a month, six months and a year before this date will show here.</Blank>}
    </Block>
  </>;
}

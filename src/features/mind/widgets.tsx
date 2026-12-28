import { day3, dow, nowMin, startOfWeek, weekIn, type ISO } from '@/lib/date';
import { go, href } from '@/lib/route';
import { useLog, useLogs, useSettings } from '@/store/store';
import { Blank, Block } from '@/ui/kit';
import { unlock } from './bell';
import { saveFree, usePrompts } from './data';
import { Write } from './draft';
import { MoodPick } from './MoodPick';
import { Questions } from './Questions';
import { sitLength } from './sit.logic';
import './mind.css';

export { ReadWidget } from '../library/ReadWidget';

export function MoodWidget({ date }: { date: ISO }) {
  return <Block title="Mood and energy"><MoodPick date={date} /></Block>;
}

export function SitWidget({ date }: { date: ISO }) {
  const sits = useLogs('sit'); const { targets, weekStart } = useSettings();
  const week = weekIn(startOfWeek(date, weekStart));
  const total = week.reduce((n, d) => n + (sits.get(d)?.mins ?? 0), 0);
  const length = sitLength(targets.sit);
  const top = Math.max(targets.sit, ...week.map((d) => sits.get(d)?.mins ?? 0));
  return <Block title="Sit" aside={<a className="link" href={href('journal', 'sit')}>Choose a pattern</a>}>
    <div className="row spread wrap">
      <p className="mind-total"><b className="head num">{total}</b> <span className="fig quiet small">min this week</span></p>
      <button type="button" className="btn main" onClick={() => { unlock(); go('journal', 'sit', 'go'); }}>Start {length} minutes</button>
    </div>
    <ol className="mind-week">{week.map((d) => {
      const m = sits.get(d)?.mins ?? 0;
      return <li key={d} data-today={d === date || undefined}>
        <span className="mind-col"><i style={{ height: `${(m / top) * 100}%` }} data-none={!m || undefined} /></span>
        <span className="fig" aria-hidden>{day3(dow(d)).charAt(0)}</span><span className="sr">{day3(dow(d))}, {m} minutes</span>
      </li>;
    })}</ol>
  </Block>;
}

export function NoteWidget({ date }: { date: ISO }) {
  const free = useLog(date, 'journal')?.free ?? '';
  return <Block title="A line for the day" aside={<a className="link" href={href('journal', date)}>Open journal</a>}>
    <Write key={date} hideLabel label="A line about this day" value={free} rows={2} placeholder="What happened, or what is on your mind" onSave={(v) => saveFree(date, v)} />
  </Block>;
}

export function ReflectWidget({ date }: { date: ISO }) {
  const prompts = usePrompts(); const part = nowMin() < 15 * 60 ? 'morning' : 'evening';
  return <Block title={part === 'morning' ? 'Morning question' : 'Evening question'} aside={<a className="link" href={href('journal', date)}>Whole page</a>}>
    {prompts === 'error' ? <Blank>The questions did not load. Reload the page to try again.</Blank>
      : prompts ? <Questions key={`${date}${part}`} date={date} part={part} n={1} prompts={prompts} />
        : <p className="quiet" aria-busy="true">Loading a question</p>}
  </Block>;
}

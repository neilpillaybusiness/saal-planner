import { FIRST } from '@/lib/date';
import { CaretLeftIcon, CaretRightIcon, DownloadSimpleIcon, PrinterIcon, TimerIcon, WindIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { add, inYear, isISO, long, today, year, type ISO } from '@/lib/date';
import { go, href, useRoute } from '@/lib/route';
import { getAll, getLog, say, setLog, useLog } from '@/store/store';
import { Blank, Block, PageHead } from '@/ui/kit';
import { saveFree, usePrompts } from './data';
import { DayFacts } from './DayFacts';
import { useDraft, Write } from './draft';
import Focus from './Focus';
import { JournalBrowse } from './JournalBrowse';
import { exportText, type Entry } from './journal.logic';
import { MoodPick } from './MoodPick';
import { Questions } from './Questions';
import Sit from './Sit';
import { Stuck } from './Stuck';
import './mind.css';

export default function Journal() {
  const [, sub, extra] = useRoute();
  if (sub === 'sit') return <Sit autostart={extra === 'go'} />;
  if (sub === 'focus') return <Focus />;
  const date = isISO(sub) && inYear(sub) ? sub : today();
  return <Day key={date} date={date} />;
}

function Good({ date }: { date: ISO }) {
  const good = useLog(date, 'journal')?.good ?? [];
  return <ol className="mind-good">{[0, 1, 2].map((i) => <GoodLine key={i} date={date} i={i} value={good[i] ?? ''} />)}</ol>;
}
function GoodLine({ date, i, value }: { date: ISO; i: number; value: string }) {
  const d = useDraft(value, (v) => saveGood(date, i, v));
  return <li><label><span className="head num" aria-hidden>{i + 1}</span><span className="sr">Good thing {i + 1}</span>
    <input className="input" value={d.text} placeholder={['Something that went well', 'Someone who helped', 'Something small you enjoyed'][i]} onChange={(e) => d.change(e.target.value)} onBlur={d.commit} /></label></li>;
}
function saveGood(date: ISO, i: number, v: string) {
  const good = [0, 1, 2].map((n) => getLog(date, 'journal')?.good?.[n] ?? '');
  if (good[i] === v) return;
  good[i] = v; setLog(date, 'journal', { good });
}

function Day({ date }: { date: ISO }) {
  const prompts = usePrompts(); const free = useLog(date, 'journal')?.free ?? '';
  const [stuck, setStuck] = useState(false); const now = today();
  const questions = (part: 'morning' | 'evening', n: number) => prompts === 'error' ? <Blank>The questions did not load. Reload the page to try again. Free writing still works.</Blank>
    : prompts ? <Questions date={date} part={part} n={n} prompts={prompts} /> : <p className="quiet" aria-busy="true">Loading questions</p>;
  return <div className="page mind-journal">
    <PageHead title={long(date)} sub={date === now ? 'Today’s page' : undefined}>
      <div className="row" role="group" aria-label="Change day">
        <button type="button" className="btn icon" aria-label="Previous day" disabled={date <= FIRST} onClick={() => go('journal', add(date, -1))}><CaretLeftIcon weight="bold" /></button>
        <button type="button" className="btn" disabled={date === now} onClick={() => go('journal')}>Today</button>
        <button type="button" className="btn icon" aria-label="Next day" disabled={date >= now} onClick={() => go('journal', add(date, 1))}><CaretRightIcon weight="bold" /></button>
      </div>
      <a className="btn" href={href('journal', 'sit')}><WindIcon weight="bold" aria-hidden />Sit</a>
      <a className="btn" href={href('journal', 'focus')}><TimerIcon weight="bold" aria-hidden />Focus</a>
    </PageHead>
    <DayFacts date={date} />
    <div className="cols wide">
      <div>
        <Block title="Morning">{questions('morning', 2)}</Block>
        <Block title="Evening">{questions('evening', 3)}</Block>
        <Block title="Three good things"><Good date={date} /></Block>
        <Block title="Free writing" className="mind-free" aside={<button type="button" className="link no-print" onClick={() => setStuck(true)}>I am stuck</button>}>
          <Write hideLabel label="Free writing" value={free} rows={10} placeholder="Anything at all. It stays on this device unless you turn on sync." onSave={(v) => saveFree(date, v)} />
        </Block>
      </div>
      <div className="no-print">
        <Block title="How the day felt"><MoodPick date={date} /></Block>
        <JournalBrowse date={date} />
        <Block title="Keep a copy">
          <div className="row wrap">
            <button type="button" className="btn" onClick={exportJournal}><DownloadSimpleIcon weight="bold" aria-hidden />Export all as text</button>
            <button type="button" className="btn" onClick={() => window.print()}><PrinterIcon weight="bold" aria-hidden />Print this day</button>
          </div>
        </Block>
      </div>
    </div>
    {stuck && prompts && prompts !== 'error' && <Stuck date={date} pool={prompts.stuck} onClose={() => setStuck(false)} />}
  </div>;
}

function exportJournal() {
  const entries = new Map(getAll('logs').filter((l) => l.kind === 'journal').map((l) => [l.date, l.v as Entry]));
  const text = exportText(entries, (d) => `${long(d)} ${year(d)}`);
  if (!text) return say('Nothing written yet, so there is nothing to export.');
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  Object.assign(document.createElement('a'), { href: url, download: `journal-${today()}.txt` }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

import { isOn } from '@/lib/sections';
import { useState } from 'react';
import { LAST, short, today } from '@/lib/date';
import { put, say, useAll, useSettings } from '@/store/store';
import { Blank, Block, Chip, Seg } from '@/ui/kit';
import { HELP, lowAreas, pickBooks, topicName, topicSlot, type Ask, type ShelfBook } from './picks';

export function Picker() {
  const owned = useAll('books'); const wheels = useAll('wheels'); const s = useSettings();
  const [ask, setAsk] = useState<Ask>({ help: 'habits', mins: 20, level: 'easy', kind: 'either' });
  const [books, setBooks] = useState<ShelfBook[] | 'loading' | 'error'>(); const [skipped, setSkipped] = useState<string[]>([]);
  const change = (p: Partial<Ask>) => { setAsk((a) => ({ ...a, ...p })); setSkipped([]); };
  const run = () => {
    if (Array.isArray(books)) return;
    setBooks('loading'); import('@/data/books.json').then((m) => setBooks(m.default as ShelfBook[]), () => setBooks('error'));
  };
  const low = lowAreas(isOn(s, 'goals') ? [...wheels].sort((a, b) => b.date.localeCompare(a.date))[0]?.scores : undefined);
  const picks = Array.isArray(books) ? pickBooks(books, ask, low, owned.map((b) => b.title), skipped, today()) : [];
  const want = (b: ShelfBook) => { put('books', { title: b.t, author: b.a, pages: b.p, topic: b.topic, status: 'want' }); say(`${b.t} is on your Want shelf`); };
  return <Block title="What should I read next?" id="next">
    <div className="stack">
      <fieldset className="field"><legend>What do you want help with?</legend><div className="row wrap lib-chips">{HELP.map((h) => <Chip key={h.id} on={ask.help === h.id} onClick={() => change({ help: h.id })}>{h.label}</Chip>)}</div></fieldset>
      <div className="row wrap top lib-asks">
        <div className="field"><span>Time a day</span><Seg label="Minutes a day" value={ask.mins} onChange={(mins) => change({ mins })} options={[10, 20, 30, 60].map((v) => ({ v, label: `${v} min` }))} /></div>
        <div className="field"><span>How heavy</span><Seg label="Level" value={ask.level} onChange={(level) => change({ level })} options={[{ v: 'easy', label: 'Easy' }, { v: 'medium', label: 'Medium' }, { v: 'deep', label: 'Deep' }]} /></div>
        <div className="field"><span>Fiction?</span><Seg label="Fiction or not" value={ask.kind} onChange={(kind) => change({ kind })} options={[{ v: 'either', label: 'Either' }, { v: 'fiction', label: 'Fiction' }, { v: 'nonfiction', label: 'Not fiction' }]} /></div>
      </div>
      {!books && <button type="button" className="btn main lib-go" onClick={run}>Show 3 picks</button>}
      {books === 'loading' && <p className="quiet" aria-busy="true">Looking through the list</p>}
      {books === 'error' && <Blank action={<button type="button" className="btn" onClick={() => { setBooks(undefined); }}>Try again</button>}>The book list did not load.</Blank>}
    </div>
    {Array.isArray(books) && (picks.length ? <>
      <ol className="lib-picks" aria-live="polite">{picks.map((p) => <li key={p.book.t}>
        <span className={`lib-cover s${topicSlot(p.book.topic)}`} aria-hidden><b>{p.book.t}</b></span>
        <div className="lib-pick">
          <h3>{p.book.t}</h3><p className="small quiet">{p.book.a}, {topicName(p.book.topic)}</p>
          <p className="small">{p.book.why} {p.reason}</p>
          <div className="row wrap"><button type="button" className="btn" onClick={() => want(p.book)}>Add to Want</button><button type="button" className="btn bare" onClick={() => setSkipped((s) => [...s, p.book.t])}>Not this one</button></div>
        </div>
        <div className="lib-finish"><p className="fig quiet tiny">Finish by</p><p className="head">{p.finish > LAST ? 'Later' : short(p.finish)}</p><p className="tiny quiet">{p.sum}</p></div>
      </li>)}</ol>
      <button type="button" className="btn" onClick={() => setSkipped((s) => [...s, ...picks.map((p) => p.book.t)])}>Not these, show 3 more</button>
    </> : <Blank action={<button type="button" className="btn" onClick={() => setSkipped([])}>Start the list again</button>}>No more books match those answers. Start again, or change an answer.</Blank>)}
  </Block>;
}

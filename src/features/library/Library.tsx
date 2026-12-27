import { PlusIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { today, year } from '@/lib/date';
import { go, useRoute } from '@/lib/route';
import { useAll, useLogs } from '@/store/store';
import { Blank, Block, Field, Num, PageHead, Ring, Seg } from '@/ui/kit';
import { BookSheet } from './BookSheet';
import { Picker } from './Picker';
import { Podcasts } from './Podcasts';
import { ReadWidget } from './ReadWidget';
import { Shelves } from './Shelf';
import './library.css';

const loadGoal = () => { try { return Number(localStorage.getItem('saal.bookGoal')) || 12; } catch { return 12; } };

export default function Library() {
  const [, tab] = useRoute(); const pods = tab === 'podcasts';
  const books = useAll('books'); const reads = useLogs('read');
  const [sheet, setSheet] = useState<string>(); const [view, setView] = useState<'shelf' | 'list'>('shelf');
  const [goal, setGoal] = useState<number | undefined>(loadGoal);
  const y = year(today());
  const finished = books.filter((b) => b.status === 'done' && b.finished && year(b.finished) === y).length;
  const mins = [...reads].filter(([d]) => year(d) === y).reduce((n, [, v]) => n + (v.mins ?? 0), 0);
  const saveGoal = (n: number | undefined) => { setGoal(n); try { if (n) localStorage.setItem('saal.bookGoal', String(n)); } catch { /* private window */ } };
  return <div className="page">
    <PageHead title="Library" sub={pods ? 'What is queued, and what you took from it.' : 'Your books, your pace, and what to read next.'}>
      <Seg label="Section" value={pods ? 'podcasts' : 'books'} onChange={(v) => go('library', v)} options={[{ v: 'books', label: 'Books' }, { v: 'podcasts', label: 'Podcasts' }]} />
      {!pods && <button type="button" className="btn main" onClick={() => setSheet('new')}><PlusIcon weight="bold" aria-hidden />Add a book</button>}
    </PageHead>
    {pods ? <Podcasts /> : <>
      <Block title="Shelves" aside={books.length ? <Seg label="View" value={view} onChange={setView} options={[{ v: 'shelf', label: 'Spines' }, { v: 'list', label: 'List' }]} /> : undefined}>
        {books.length ? <Shelves books={books} view={view} onOpen={setSheet} />
          : <Blank action={<button type="button" className="btn main" onClick={() => setSheet('new')}>Add a book</button>}>Books you want, are reading and have finished are here. Add one, or pick from the list below.</Blank>}
      </Block>
      <div className="cols wide">
        <Picker />
        <div>
          <ReadWidget date={today()} />
          <Block title={`${y} so far`}>
            <div className="lib-year">
              <Ring value={goal ? finished / goal : 0} size={136} width={13} label={`${finished} of ${goal ?? 0} books finished`}><b className="head num">{finished}</b><span className="fig quiet tiny">of {goal ?? 0}</span></Ring>
              <div className="stack">
                <p className="small">Books finished in {y}. <span className="fig quiet">{mins} min</span> of reading logged.</p>
                <Field label="Goal for the year"><Num value={goal} min={1} max={300} step={1} onChange={saveGoal} className="lib-goal" /></Field>
              </div>
            </div>
          </Block>
        </div>
      </div>
    </>}
    {sheet && <BookSheet key={sheet} id={sheet === 'new' ? undefined : sheet} onClose={() => setSheet(undefined)} />}
  </div>;
}

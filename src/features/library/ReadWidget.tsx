import { useState } from 'react';
import type { ISO } from '@/lib/date';
import { href, useRoute } from '@/lib/route';
import { useAll, useLog, useSettings } from '@/store/store';
import { Bar, Block } from '@/ui/kit';
import { PageBox } from './PageBox';
import { topicSlot } from './picks';
import { logReading } from './reading';
import './library.css';

export function ReadWidget({ date }: { date: ISO }) {
  const onLibrary = useRoute()[0] === 'library';
  const log = useLog(date, 'read'); const { targets } = useSettings();
  const reading = useAll('books').filter((b) => b.status === 'reading').sort((a, b) => b.u - a.u);
  const [id, setId] = useState('');
  const book = reading.find((b) => b.id === id) ?? reading.find((b) => b.id === log?.bookId) ?? reading[0];
  const mins = log?.mins ?? 0;
  return <Block title="Read" aside={onLibrary ? undefined : <a className="link" href={href('library')}>Library</a>}>
    <div className="stack">
      <p className="lib-mins"><b className="head num">{mins}</b> <span className="fig quiet small">of {targets.read} min</span></p>
      <Bar value={mins} max={targets.read} label="Reading minutes against your daily target" />
      <div className="row wrap lib-add" role="group" aria-label="Add reading minutes">
        {[5, 15, 30].map((n) => <button type="button" key={n} className="btn" onClick={() => logReading(date, n, 0, book?.id)}>+{n}<span className="sr"> minutes</span></button>)}
        <button type="button" className="btn bare" disabled={!mins} onClick={() => logReading(date, -5)}>−5<span className="sr"> minutes</span></button>
      </div>
      {book ? <div className="lib-now">
        <i className={`lib-mini s${topicSlot(book.topic)}`} aria-hidden />
        <div className="lib-now-name">
          {reading.length > 1 ? <label className="field"><span className="sr">Current book</span><select className="input" value={book.id} onChange={(e) => setId(e.target.value)}>{reading.map((b) => <option key={b.id} value={b.id}>{b.title}</option>)}</select></label>
            : <b>{book.title}</b>}
          {book.author && <p className="quiet small">{book.author}</p>}
        </div>
        <PageBox key={book.id} book={book} date={date} />
      </div> : <p className="quiet small">No book open. <a href={href('library')}>Put one on the Reading shelf</a> to track your page.</p>}
    </div>
  </Block>;
}

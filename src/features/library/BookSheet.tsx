import { LAST } from '@/lib/date';
import { useState } from 'react';
import { today } from '@/lib/date';
import type { Book } from '@/store/schema';
import { act, del, patch, put, useLogs, useOne } from '@/store/store';
import { Field, Num, Seg, Sheet, Stepper } from '@/ui/kit';
import { dayMonth, finishDate, TOPICS, topicName, usualPages } from './picks';
import { logReading } from './reading';

export function BookSheet({ id, onClose }: { id?: string; onClose: () => void }) {
  const book = useOne('books', id); const reads = useLogs('read');
  const [f, setF] = useState<Partial<Book>>(() => book ?? { title: '', status: 'want' });
  const [pace, setPace] = useState(() => usualPages([...reads].filter(([d]) => d <= today()).sort().slice(-14).map(([, v]) => v)) ?? 15);
  const [mins, setMins] = useState<number>(); const [tried, setTried] = useState(false);
  const set = (p: Partial<Book>) => setF((x) => ({ ...x, ...p }));
  const finish = f.pages ? finishDate(f.pages, f.page ?? 0, pace, today()) : null;
  const save = () => {
    if (!f.title?.trim()) return setTried(true);
    const status = f.status ?? 'want';
    const finished = status === 'done' ? (book?.finished ?? today()) : undefined;
    const clean = { ...f, title: f.title.trim(), author: f.author?.trim() || undefined, status, finished, page: status === 'done' && f.pages ? f.pages : f.page };
    if (book) {
      patch('books', book.id, clean);
      // Pages turned here count towards today. Finishing a book does not credit the unread rest.
      const turned = (clean.page ?? 0) - (book.page ?? 0);
      if (turned && status !== 'done') logReading(today(), 0, turned, book.id);
    } else put('books', { ...clean, title: clean.title });
    if (mins && mins > 0) logReading(today(), mins, 0, book?.id);
    onClose();
  };
  return <Sheet title={book ? 'Book' : 'Add a book'} onClose={onClose} onSubmit={save} foot={<>
    {book ? <button type="button" className="btn danger" onClick={() => { act(`Deleted ${book.title}`, () => del('books', book.id)); onClose(); }}>Delete</button> : <button type="button" className="btn" onClick={onClose}>Cancel</button>}
    <button type="submit" className="btn main">{book ? 'Save' : 'Add book'}</button>
  </>}>
    <Field label="Title" hint={tried && !f.title?.trim() ? <b role="alert">Type the title, so it can stand on the shelf.</b> : undefined}><input className="input" value={f.title ?? ''} aria-invalid={tried && !f.title?.trim()} autoFocus={!book} onChange={(e) => set({ title: e.target.value })} /></Field>
    <Field label="Author"><input className="input" value={f.author ?? ''} onChange={(e) => set({ author: e.target.value })} /></Field>
    <div className="field"><span>Shelf</span><Seg label="Shelf" value={f.status ?? 'want'} onChange={(status) => set({ status })} options={[{ v: 'want', label: 'Want' }, { v: 'reading', label: 'Reading' }, { v: 'done', label: 'Finished' }, { v: 'left', label: 'Put down' }]} /></div>
    <Field label="Topic"><select className="input" value={f.topic ?? ''} onChange={(e) => set({ topic: e.target.value || undefined })}><option value="">No topic</option>{TOPICS.map((t) => <option key={t} value={t}>{topicName(t)}</option>)}</select></Field>
    <div className="row top"><Field label="Pages"><Num value={f.pages} min={1} max={5000} step={1} onChange={(pages) => set({ pages })} /></Field><Field label="On page"><Num value={f.page} min={0} max={f.pages} step={1} onChange={(page) => set({ page })} /></Field></div>
    {f.status !== 'done' && f.pages ? <div className="field"><span>Pages a day</span><Stepper value={pace} min={1} max={300} label="Pages a day" onChange={setPace} />
      <p className="small">{finish ? `At ${pace} pages a day you finish ${finish > LAST ? 'after this year ends' : `on ${dayMonth(finish, today())}`}. That is ${f.pages - (f.page ?? 0)} pages left.` : 'You are on the last page.'}</p></div> : null}
    {book && <Field label="Minutes read just now" hint="Added to today when you save."><Num value={mins} min={1} max={600} step={1} onChange={setMins} /></Field>}
    <div className="field"><span>Rating</span><Seg label="Rating out of 5" value={f.rating ?? 0} onChange={(n) => set({ rating: n || undefined })} options={[{ v: 0, label: 'None' }, ...[1, 2, 3, 4, 5].map((n) => ({ v: n, label: n }))]} /></div>
    <Field label="What you took from it"><textarea className="input" value={f.note ?? ''} onChange={(e) => set({ note: e.target.value })} /></Field>
  </Sheet>;
}

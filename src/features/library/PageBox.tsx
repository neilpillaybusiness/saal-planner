import { useEffect, useState } from 'react';
import type { ISO } from '@/lib/date';
import type { Book } from '@/store/schema';
import { setPage } from './reading';

/** Saves on Enter or when you leave the box, so half-typed numbers are never logged. */
export function PageBox({ book, date }: { book: Book; date: ISO }) {
  const [text, setText] = useState(String(book.page ?? ''));
  useEffect(() => setText(String(book.page ?? '')), [book.id, book.page]);
  const commit = () => { if (text.trim() === '') setText(String(book.page ?? '')); else setPage(date, book.id, Number(text)); };
  return <label className="field lib-page"><span>On page{book.pages ? ` of ${book.pages}` : ''}</span>
    <input className="input num" type="number" inputMode="numeric" min={0} max={book.pages} value={text} onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && commit()} />
  </label>;
}

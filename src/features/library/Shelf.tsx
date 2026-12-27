import type { CSSProperties } from 'react';
import { short } from '@/lib/date';
import type { Book } from '@/store/schema';
import { Blank } from '@/ui/kit';
import { topicName, topicSlot } from './picks';

const SHELVES = [['reading', 'Reading'], ['want', 'Want'], ['done', 'Finished'], ['left', 'Put down']] as const;
/** A thicker book is wider and a little taller, as on a real shelf. */
export const spine = (pages = 250): CSSProperties => ({ width: Math.round(Math.min(84, Math.max(46, 34 + pages / 12))), height: Math.round(Math.min(240, Math.max(160, 140 + pages / 5))) });

export function Shelves({ books, view, onOpen }: { books: Book[]; view: 'shelf' | 'list'; onOpen: (id: string) => void }) {
  return <div className={`lib-shelves ${view}`}>{SHELVES.map(([status, name]) => {
    const list = books.filter((b) => b.status === status).sort((a, b) => (b.finished ?? '').localeCompare(a.finished ?? '') || b.u - a.u);
    if (!list.length && status === 'left') return null;
    return <section key={status} aria-label={`${name}, ${list.length} books`} style={{ flexGrow: list.length + 1 }}>
      <h3 className="lib-shelfname">{name} <span className="fig quiet">{list.length}</span></h3>
      {!list.length ? <Blank>{status === 'reading' ? 'Nothing open. Tap a book on Want and mark it Reading.' : status === 'want' ? 'Books you mean to read go here.' : 'Finished books collect here.'}</Blank>
          : view === 'shelf' ? <ul className="lib-shelf">{list.map((b) => {
          const read = status === 'reading' && b.pages ? Math.round(Math.min(1, (b.page ?? 0) / b.pages) * 100) : undefined;
          return <li key={b.id}>
            <button type="button" className={`lib-spine s${topicSlot(b.topic)}`} style={spine(b.pages)} onClick={() => onOpen(b.id)} title={`${b.title}${b.author ? `, ${b.author}` : ''}${read === undefined ? '' : `, ${read}% read`}`}>
              {read ? <i className="lib-lit" style={{ height: `${read}%` }} /> : null}
              <span className="lib-title">{b.title}</span>{' '}
              {read !== undefined && <span className="lib-pct fig">{read}%</span>}
              <span className="sr">{[read !== undefined && ' read', b.author && ` by ${b.author}`, b.topic && `, ${topicName(b.topic)}`, b.pages && `, ${b.pages} pages`].filter(Boolean).join('')}</span>
            </button></li>;
        })}</ul>
          : <ul className="lines">{list.map((b) => <li key={b.id}><button type="button" className="lib-row" onClick={() => onOpen(b.id)}>
            <i className={`lib-mini s${topicSlot(b.topic)}`} aria-hidden />
            <span className="grow"><b>{b.title}</b><span className="quiet small">{[b.author, b.topic && topicName(b.topic)].filter(Boolean).join(', ')}</span></span>
            <span className="lib-read fig tiny quiet">{status === 'done' ? <>{b.finished && <time>{short(b.finished)}</time>}<span>{b.rating ? `${b.rating} of 5` : 'Not rated'}</span></> : b.pages ? `${b.page ?? 0} / ${b.pages}` : ''}</span>
          </button></li>)}</ul>}
    </section>;
  })}</div>;
}

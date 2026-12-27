import type { ISO } from '@/lib/date';
import { getLog, getOne, patch, setLog } from '@/store/store';

export function logReading(date: ISO, mins: number, pages = 0, bookId?: string) {
  const cur = getLog(date, 'read');
  setLog(date, 'read', { mins: Math.max(0, (cur?.mins ?? 0) + mins), ...(pages || cur?.pages ? { pages: Math.max(0, (cur?.pages ?? 0) + pages) } : {}), ...(bookId ? { bookId } : {}) });
}
/** Move the bookmark and count the pages turned towards the day. */
export function setPage(date: ISO, bookId: string, page: number | undefined) {
  const book = getOne('books', bookId); if (!book || page === undefined) return;
  const next = Math.max(0, Math.round(book.pages ? Math.min(book.pages, page) : page));
  const turned = next - (book.page ?? 0);
  if (!turned) return;
  patch('books', bookId, { page: next, status: book.status === 'want' ? 'reading' : book.status });
  logReading(date, 0, turned, bookId);
}

import { del, put, getOne, patch } from '@/store/store';
import type { ISO } from '@/lib/date';
import type { State } from './habits.logic';

/** Put a sticker on a day, or peel it off (state undefined). Filling in an earlier day moves the start date back. */
export function mark(habitId: string, date: ISO, state: State | undefined) {
  const id = `${habitId}:${date}`;
  if (!state) { del('checks', id); return; }
  put('checks', { id, habitId, date, state });
  const h = getOne('habits', habitId);
  if (h && date < h.since) patch('habits', habitId, { since: date });
}

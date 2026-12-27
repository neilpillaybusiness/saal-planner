/** Editing and deleting repeating events: only this one, this and later, or every one. Pure. */
import { add, diff, dow, type ISO } from '@/lib/date';
import type { Event } from '@/store/schema';

export type Scope = 'one' | 'later' | 'every';
export type Draft = Omit<Event, 'id' | 'u'>;
type Doc = Omit<Event, 'u'>;

const tidy = (e: Doc): Doc => {
  const out = { ...e };
  for (const k of Object.keys(out) as (keyof Doc)[]) if (out[k] === undefined) delete out[k];
  return out;
};

/** `edit.date` is the (possibly moved) day of the occurrence that was opened on `occDate`. Returns the records to save. */
export function applyEdit(ev: Event, occDate: ISO, edit: Draft, scope: Scope, newId: string): Doc[] {
  const r = ev.repeat;
  if (!r) return [tidy({ ...edit, id: ev.id })];
  if (scope === 'one') {
    return [{ ...ev, repeat: { ...r, except: [...(r.except ?? []), occDate] } }, tidy({ ...edit, id: newId, repeat: undefined })];
  }
  const delta = diff(edit.date, occDate);
  const shifted = (from: Draft['repeat'], keep: (d: ISO) => boolean): Draft['repeat'] => {
    if (!from) return undefined;
    const sameDays = from.days && r.days && from.days.join() === r.days.join();
    const except = (r.except ?? []).filter(keep).map((d) => add(d, delta));
    const days = delta && sameDays ? from.days!.map((d) => (((d + delta) % 7) + 7) % 7) : from.days;
    return { ...from, ...(days ? { days } : {}), ...(except.length ? { except } : { except: undefined }) };
  };
  if (scope === 'later' && occDate > ev.date) {
    return [{ ...ev, repeat: { ...r, until: add(occDate, -1) } }, tidy({ ...edit, id: newId, repeat: shifted(edit.repeat, (d) => d >= occDate) })];
  }
  if (!edit.repeat) return [tidy({ ...edit, id: ev.id })];
  const date = add(ev.date, delta);
  const endDate = edit.endDate ? add(date, diff(edit.endDate, edit.date)) : undefined;
  return [tidy({ ...edit, id: ev.id, date, endDate, repeat: shifted(edit.repeat, () => true) })];
}

/** What deleting does: either a changed record to save, or remove the whole thing. */
export function removeOcc(ev: Event, occDate: ISO, scope: Scope): { save: Event } | { remove: string } {
  const r = ev.repeat;
  if (!r || scope === 'every' || (scope === 'later' && occDate <= ev.date)) return { remove: ev.id };
  return { save: { ...ev, repeat: scope === 'one' ? { ...r, except: [...(r.except ?? []), occDate] } : { ...r, until: add(occDate, -1) } } };
}

export type RepeatKind = 'none' | 'day' | 'weekdays' | 'week' | 'month' | 'year' | 'custom';
export function repeatKind(r: Event['repeat'], date: ISO): RepeatKind {
  if (!r) return 'none';
  if (r.every > 1) return 'custom';
  if (r.freq !== 'week') return r.freq;
  const days = [...(r.days ?? [dow(date)])].sort().join('');
  return days === '12345' ? 'weekdays' : 'week';
}

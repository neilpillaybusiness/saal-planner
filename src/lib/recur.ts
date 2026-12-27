import type { Event } from '@/store/schema';
import { add, addMonths, diff, dom, dow, month, startOfWeek, type ISO } from './date';

export interface Occ { ev: Event; /** first day of this occurrence */ date: ISO; /** last day, inclusive */ end: ISO; key: string }

/** Every occurrence that touches [from, to], sorted by day, all-day first, then start time. */
export function occurrences(events: Event[], from: ISO, to: ISO): Occ[] {
  const out: Occ[] = [];
  for (const ev of events) {
    const len = ev.endDate && ev.endDate > ev.date ? diff(ev.endDate, ev.date) : 0;
    const push = (d: ISO) => { const end = add(d, len); if (end >= from && d <= to && !ev.repeat?.except?.includes(d)) out.push({ ev, date: d, end, key: `${ev.id}:${d}` }); };
    const r = ev.repeat;
    if (!r) { push(ev.date); continue; }
    const last = r.until && r.until < to ? r.until : to; const every = Math.max(1, r.every || 1); const lo = add(from, -len);
    if (r.freq === 'day') {
      let d = ev.date; if (d < lo) d = add(d, Math.ceil(diff(lo, d) / every) * every);
      for (; d <= last; d = add(d, every)) push(d);
    } else if (r.freq === 'week') {
      const days = r.days?.length ? r.days : [dow(ev.date)]; const w0 = startOfWeek(ev.date, 1);
      let w = w0; if (lo > w0) w = add(w0, Math.floor(diff(lo, w0) / (7 * every)) * 7 * every);
      for (; w <= last; w = add(w, 7 * every)) for (const x of days) { const d = add(w, (x + 6) % 7); if (d >= ev.date && d <= last) push(d); }
    } else {
      // Counted from the first date each time, so the 31st never drifts to the 28th. Months without that day are skipped.
      const stepM = (r.freq === 'month' ? 1 : 12) * every;
      const gap = Math.max(0, Math.floor(diff(lo, ev.date) / 31 / stepM) - 1);
      for (let i = gap; ; i++) { const d = addMonths(ev.date, i * stepM); if (d > last) break; if (dom(d) === dom(ev.date) && (r.freq === 'month' || month(d) === month(ev.date))) push(d); }
    }
  }
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.ev.start ?? -1) - (b.ev.start ?? -1)));
}
/** The same occurrences keyed by every day they cover. */
export function byDay(occ: Occ[], from: ISO, to: ISO): Map<ISO, Occ[]> {
  const m = new Map<ISO, Occ[]>();
  for (const o of occ) for (let d = o.date < from ? from : o.date; d <= o.end && d <= to; d = add(d, 1)) { const a = m.get(d); a ? a.push(o) : m.set(d, [o]); }
  return m;
}

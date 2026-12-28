/** All dates in the planner are local calendar days written as YYYY-MM-DD. Maths runs in UTC so clocks changing never shifts a day. */
import { YEAR } from '@/brand';
export type ISO = string;
const DAY = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');

export const toISO = (d: Date): ISO => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const FIRST: ISO = `${YEAR}-01-01`; export const LAST: ISO = `${YEAR}-12-31`;
export const inYear = (iso: ISO) => iso >= FIRST && iso <= LAST;
export const clampDay = (iso: ISO): ISO => (iso < FIRST ? FIRST : iso > LAST ? LAST : iso);
/** The days of a week that belong to the planner's year: 1 January is a Friday, so its first week has three. */
export const weekIn = (start: ISO): ISO[] => range(start, 7).filter(inYear);
/** "16 to 22 Aug", "28 Jun to 4 Jul", "1 to 3 Jan" */
export const spanOf = (start: ISO): string => { const w = weekIn(start); const a = w[0] ?? FIRST; const b = w.at(-1) ?? FIRST; return `${dom(a)}${month(a) === month(b) ? '' : ` ${mon3(month(a))}`} to ${dom(b)} ${mon3(month(b))}`; };
/** A goal's own deadline: "in eight weeks" is eight weeks from its start, otherwise the end of the year. */
export const dueOf = (title: string, start: ISO): ISO => { const m = /\bin (a|one|two|three|four|five|six|seven|eight|nine|ten|twelve|\d+) (week|month)s?\b/i.exec(title); if (!m) return LAST; const w = m[1].toLowerCase(); const n = Number(w) || { a: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12 }[w] || 1; return clampDay(m[2].toLowerCase() === 'week' ? add(start, n * 7) : addMonths(start, n)); };
/** The sample year is shown on a day in its middle, whatever the real date is. */
export const SAMPLE_DAY: ISO = `${YEAR}-08-18`;
const sampling = () => typeof window !== 'undefined' && window.localStorage.getItem('saal-sample') !== null;
/** before = the year has not started, after = it is over. */
export const phase = (): 'before' | 'during' | 'after' | 'sample' => { if (sampling()) return 'sample'; const d = toISO(new Date()); return d < FIRST ? 'before' : d > LAST ? 'after' : 'during'; };
/** The planner's current day. Outside the year it rests on the first or last page. */
export const today = (): ISO => (sampling() ? SAMPLE_DAY : clampDay(toISO(new Date())));
export const daysToGo = () => Math.max(0, diff(FIRST, toISO(new Date())));
const utc = (iso: ISO) => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d); };
const fromUTC = (t: number): ISO => new Date(t).toISOString().slice(0, 10);

export const make = (y: number, m: number, d: number): ISO => fromUTC(Date.UTC(y, m - 1, d));
export const add = (iso: ISO, n: number): ISO => fromUTC(utc(iso) + n * DAY);
export const diff = (a: ISO, b: ISO): number => Math.round((utc(a) - utc(b)) / DAY);
/** 0 = Sunday … 6 = Saturday */
export const dow = (iso: ISO): number => new Date(utc(iso)).getUTCDay();
export const year = (iso: ISO) => Number(iso.slice(0, 4));
export const month = (iso: ISO) => Number(iso.slice(5, 7));
export const dom = (iso: ISO) => Number(iso.slice(8, 10));
export const daysInMonth = (y: number, m: number) => new Date(Date.UTC(y, m, 0)).getUTCDate();
export const daysInYear = (y: number) => diff(make(y + 1, 1, 1), make(y, 1, 1));
export const dayOfYear = (iso: ISO) => diff(iso, make(year(iso), 1, 1)) + 1;
export const addMonths = (iso: ISO, n: number): ISO => {
  const m0 = month(iso) - 1 + n; const y = year(iso) + Math.floor(m0 / 12); const m = ((m0 % 12) + 12) % 12 + 1;
  return make(y, m, Math.min(dom(iso), daysInMonth(y, m)));
};
export const startOfWeek = (iso: ISO, weekStart: number): ISO => add(iso, -((dow(iso) - weekStart + 7) % 7));
export const range = (from: ISO, n: number): ISO[] => Array.from({ length: n }, (_, i) => add(from, i));
export const isISO = (s: unknown): s is ISO => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && fromUTC(utc(s)) === s;

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export const mon3 = (m: number) => MONTHS[m - 1].slice(0, 3);
export const day3 = (d: number) => DAYS[d].slice(0, 3);
/** "Mon 4 Jan" */
export const short = (iso: ISO) => `${day3(dow(iso))} ${dom(iso)} ${mon3(month(iso))}`;
/** "Monday 4 January" */
export const long = (iso: ISO) => `${DAYS[dow(iso)]} ${dom(iso)} ${MONTHS[month(iso) - 1]}`;
export const relative = (iso: ISO, from = today()) => {
  const n = diff(iso, from); if (from === FIRST && phase() === 'before') return short(iso); // "Tomorrow" would be wrong until the year begins
  if (n === 0) return 'Today'; if (n === 1) return 'Tomorrow'; if (n === -1) return 'Yesterday';
  if (n > 1 && n < 7) return DAYS[dow(iso)]; return short(iso) + (year(iso) !== year(from) ? ` ${year(iso)}` : '');
};

/** Minutes since midnight. */
export const nowMin = () => { const p = phase(); if (p === 'before') return 0; if (p === 'after') return 1439; if (p === 'sample') return 14 * 60 + 20; const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
export const clock = (min: number, h24 = false) => {
  const m = ((min % 1440) + 1440) % 1440; const h = Math.floor(m / 60); const mm = m % 60;
  if (h24) return `${pad(h)}:${pad(mm)}`;
  return `${h % 12 || 12}${mm ? ':' + pad(mm) : ''}${h < 12 ? 'am' : 'pm'}`;
};
/** For <input type="time"> */
export const hhmm = (min: number) => clock(min, true);
export const fromHHMM = (s: string) => { const [h, m] = s.split(':').map(Number); return h * 60 + (m || 0); };
export const duration = (min: number) => { const h = Math.floor(min / 60); const m = Math.round(min % 60); return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`; };

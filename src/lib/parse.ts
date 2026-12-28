/** Turns one typed line ("dentist tue 11am") into an event or task. Pure rules, no libraries. */
import type { Repeat } from '@/store/schema';
import { FIRST, inYear, LAST, add, addMonths, clock, day3, daysInMonth, diff, dom, dow, make, mon3, month, short, year, type ISO } from './date';

export interface Parsed {
  kind: 'event' | 'task'; title: string; date?: ISO; endDate?: ISO; start?: number; end?: number; repeat?: Repeat;
  catHint?: string; pri?: 1 | 2 | 3; mins?: number;
  /** human phrases of what was understood */
  bits: string[];
  /** true when the words named a day (false when the date was only inferred from a time or repeat) */
  dated: boolean;
}

const MON = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b';
const ORD = '(?:st|nd|rd|th)?';
/** 12 feb [2028] | feb 12 [2028]. Five groups: d, mon, mon, d, year. */
const DMY = `(?:(?<![\\d:./])(\\d{1,2})${ORD}\\s*(?:of\\s+)?(${MON})|\\b(${MON})\\s*(\\d{1,2})(?![\\d:])${ORD}(?!\\s?[ap]m))(?:,?\\s*(20\\d\\d)(?!\\d))?`;
const WD = '(?:mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?|mon|tues|tue|weds|wed|thurs|thur|thu|fri|sat|sun)\\b';
const DASH = '\\s*(?:-|–|\\bto\\b|\\btill\\b|\\buntil\\b)\\s*';
const TIME = '(?:noon|midday|midnight|\\d{1,2}(?:[:.]\\d{2})?\\s?(?:am|pm)\\b|\\d{1,2}:\\d{2}|\\d{1,2}h(?:\\d{2})?\\b|\\d{1,2})';

const monthNo = (s: string) => ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(s.slice(0, 3)) + 1;
const wdNo = (s: string) => ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].indexOf(s.slice(0, 3));
const NUM: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const toNum = (s: string) => NUM[s] ?? Number(s);
const valid = (y: number, m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(y, m);

/** A day with an optional year, resolved later so the past can roll forward. */
interface Day { d: number; m: number; y?: number }
const dayFrom = (g: (string | undefined)[]): Day => ({ d: Number(g[0] ?? g[3]), m: monthNo((g[1] ?? g[2])!), y: g[4] ? Number(g[4]) : undefined });
/** The first date with this day and month that is on or after `from`. */
function onOrAfter(x: Day, from: ISO): ISO | undefined {
  if (x.y) return valid(x.y, x.m, x.d) ? make(x.y, x.m, x.d) : undefined;
  for (let y = year(from); y < year(from) + 9; y++) if (valid(y, x.m, x.d) && make(y, x.m, x.d) >= from) return make(y, x.m, x.d);
  return undefined;
}

interface T { min: number; suffix?: 'am' | 'pm'; strong: boolean; h: number }
function readTime(s: string): T | undefined {
  if (s === 'noon' || s === 'midday') return { min: 720, strong: true, h: 12, suffix: 'pm' };
  if (s === 'midnight') return { min: 0, strong: true, h: 0, suffix: 'am' };
  const m = /^(\d{1,2})(?:[:.h](\d{2}))?\s?(am|pm|h)?$/.exec(s); if (!m) return undefined;
  let h = Number(m[1]); const mm = Number(m[2] ?? 0); const suffix = m[3] === 'am' || m[3] === 'pm' ? m[3] : undefined;
  if (mm > 59 || h > (suffix ? 12 : 23) || (suffix && h < 1)) return undefined;
  if (suffix) h = (h % 12) + (suffix === 'pm' ? 12 : 0);
  return { min: h * 60 + mm, suffix, h: Number(m[1]), strong: !!suffix || s.includes(':') || m[3] === 'h' || s.includes('h') };
}
const withSuffix = (t: T, suffix: 'am' | 'pm') => ((t.h % 12) + (suffix === 'pm' ? 12 : 0)) * 60 + (t.min % 60);
/** "7-8am" borrows the am; "11-1pm" starts in the morning. */
function readRange(a: T, b: T): { start: number; end: number } {
  let start = a.min; let end = b.min;
  if (!a.suffix && b.suffix && a.h >= 1 && a.h <= 12) { start = withSuffix(a, b.suffix); if (start >= end) start = withSuffix(a, b.suffix === 'pm' ? 'am' : 'pm'); }
  if (a.suffix && !b.suffix && b.h <= 12 && end <= start) end = withSuffix(b, 'pm');
  return { start, end };
}

function repeatWords(r: Repeat, date: ISO): string {
  const unit = { day: 'day', week: 'week', month: 'month', year: 'year' }[r.freq];
  const many = r.every > 1 ? `every ${r.every} ${unit}s` : `every ${unit}`;
  if (r.freq === 'week' && r.days?.length) {
    const key = [...r.days].sort().join('');
    const list = key === '12345' ? 'weekday' : key === '06' ? 'weekend' : [...r.days].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).map(day3).join(', ');
    return r.every > 1 ? `${many} on ${list}` : `every ${list}`;
  }
  if (r.freq === 'month') { const n = dom(date); const sfx = n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'; return `${many} on the ${n}${sfx}`; }
  return many;
}

export function parseEntry(text: string, now: { today: ISO; min: number; h24?: boolean }): Parsed {
  const raw = text.replace(/\s+/g, ' ').trim();
  let s = raw.replace(/[A-Z]/g, (c) => c.toLowerCase()); // same length as raw, so spans line up
  const gone = new Array<boolean>(raw.length).fill(false);
  const eat = (from: number, len: number) => { gone.fill(true, from, from + len); s = s.slice(0, from) + '\u0001'.repeat(len) + s.slice(from + len); };
  /** Run `fn` on each match; a match is removed from the title unless fn returns false. */
  const take = (pattern: string, fn: (g: (string | undefined)[], m: RegExpExecArray) => boolean | void) => {
    const re = new RegExp(pattern, 'gu'); let m: RegExpExecArray | null;
    while ((m = re.exec(s))) if (fn(m.slice(1), m) !== false) eat(m.index, m[0].length);
  };
  const before = (i: number) => s.slice(0, i);
  const after = (i: number) => s.slice(i);

  let pri: Parsed['pri']; let catHint: string | undefined; let mins: number | undefined; let spanDays: number | undefined;
  let start: number | undefined; let end: number | undefined; let repeat: Repeat | undefined; let due = false;
  let abs: Day | undefined; let absEnd: Day | undefined; let rel: ISO | undefined; let relEnd: ISO | undefined;
  let weekday: { n: number; next: boolean } | undefined; let monthDay: number | undefined; let until: Day | ISO | number | undefined;
  const dated = () => !!(abs || rel || weekday || monthDay);

  take('(?<![^\\s\\u0001])(!{1,3})(?![^\\s])', (g) => { pri = (4 - g[0]!.length) as 1 | 2 | 3; });
  take('(?<=\\w)(!{2,3})$', (g) => { pri = (4 - g[0]!.length) as 1 | 2; });
  take('^urgent\\b(?!\\s+care):?|\\burgent$', () => { pri = 1; });
  take('(?<!\\S)#([\\p{L}][\\p{L}\\p{N}_-]*)', (g, m) => { catHint = raw.slice(m.index + 1, m.index + 1 + g[0]!.length); });

  take('\\bfor\\s+(\\d+(?:\\.\\d+)?|an?|half an?|one|two|three)\\s*(minutes?|mins?|m|hours?|hrs?|h|days?)\\b(?:\\s*(\\d{1,2})\\s*(?:minutes?|mins?|m)?\\b)?', (g) => {
    const n = g[0]!.startsWith('half') ? 0.5 : toNum(g[0]!);
    if (g[1]!.startsWith('d')) spanDays = n; else mins = Math.round(g[1]!.startsWith('h') ? n * 60 + Number(g[2] ?? 0) : n);
  });

  // repeats
  const rep = (freq: Repeat['freq'], every = 1, days?: number[]) => { repeat = { freq, every, ...(days ? { days } : {}) }; };
  take('\\bevery\\s+(other\\s+|\\d+\\s+)?(day|week|month|year)s?\\b', (g) => rep(g[1] as Repeat['freq'], g[0] ? (g[0].startsWith('other') ? 2 : Number(g[0])) || 1 : 1));
  take('\\b(?:every\\s+|on\\s+)?weekdays\\b|\\bevery\\s+weekday\\b', () => rep('week', 1, [1, 2, 3, 4, 5]));
  take('\\b(?:every\\s+|on\\s+)?weekends\\b|\\bevery\\s+weekend\\b', () => rep('week', 1, [6, 0]));
  take('\\bevery\\s+(?:morning|evening|night)\\b', () => rep('day'));
  take('\\bfortnightly\\b', () => rep('week', 2));
  take('\\bevery\\s+(\\d{1,2})(?:st|nd|rd|th)\\b', (g) => { rep('month'); monthDay = Number(g[0]); });
  take(`\\bevery\\s+(?=${DMY})`, () => rep('year'));

  // date ranges, before times so "12-18 feb" is never a clock
  const range = (a: Day, b: Day) => { if (!a.d || !b.d) return false; abs = a; absEnd = b; return true; };
  take(`(?:\\bfrom\\s+)?${DMY}${DASH}${DMY}`, (g) => range(dayFrom(g.slice(0, 5)), dayFrom(g.slice(5, 10))));
  take(`(?:\\bfrom\\s+)?(?<![\\d:./])(\\d{1,2})${ORD}${DASH}(\\d{1,2})${ORD}\\s*(?:of\\s+)?(${MON})(?:,?\\s*(20\\d\\d))?`, (g) => {
    const m = monthNo(g[2]!); const y = g[3] ? Number(g[3]) : undefined; return range({ d: Number(g[0]), m, y }, { d: Number(g[1]), m, y });
  });
  take(`(?:\\bfrom\\s+)?\\b(${MON})\\s*(\\d{1,2})${ORD}${DASH}(\\d{1,2})${ORD}(?![\\d:.]|\\s?[ap]m|h\\b)(?:,?\\s*(20\\d\\d))?`, (g) => {
    const m = monthNo(g[0]!); const y = g[3] ? Number(g[3]) : undefined; return range({ d: Number(g[1]), m, y }, { d: Number(g[2]), m, y });
  });

  take(`\\b(?:until|till)\\s+(?:${DMY}|(${WD})|(${MON}))`, (g) => {
    until = g[5] ? wdNo(g[5]) : g[6] ? { d: 0, m: monthNo(g[6]) } : dayFrom(g);
  });

  // times
  take(`(?:\\b(?:from|at)\\s+|@\\s*)?(?<![\\d:./#\\w])(${TIME})${DASH}(${TIME})(?![\\w:/])`, (g) => {
    if (start !== undefined) return false;
    const a = readTime(g[0]!); const b = readTime(g[1]!); if (!a || !b || !(a.strong || b.strong)) return false;
    ({ start, end } = readRange(a, b));
  });
  take(`(?:\\b(?:from|at)\\s+|@\\s*)?(?<![\\d:./#\\w])(${TIME})(?![\\w:/])`, (g, m) => {
    if (start !== undefined) return false;
    const t = readTime(g[0]!); if (!t?.strong) return false;
    if (/^\d+h$/.test(g[0]!) && t.h < 13 && !/^(at|@)/.test(m[0])) return false; // "2h revision" is a length, not 2am
    start = t.min;
  });
  take('(?:\\bat\\s+|@\\s*)(\\d{1,2})(?=\\s*$|\\s+(?:today|tonight|tomorrow|on|for|every|next)\\b|\\s*\\u0001)', (g) => {
    const h = Number(g[0]); if (start !== undefined || h < 1 || h > 23) return false; start = (h < 8 || (h < 12 && /\btonight\b/i.test(raw)) ? h + 12 : h) * 60;
  });

  // single dates
  take(`(?:\\b(by|due)\\s+|\\bon\\s+)?${DMY}`, (g) => {
    if (abs) return false; const x = dayFrom(g.slice(1)); if (!valid(x.y ?? 2028, x.m, x.d)) return false;
    abs = x; due ||= !!g[0];
  });
  take('(?:\\b(by|due)\\s+|\\bon\\s+)?(?<![\\d/.:])(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}|\\d{2}))?(?![\\d/])(?!\\s*(?:marathon|cup|kg|price|off)\\b)', (g, m) => {
    if (dated() || /24\/7/.test(m[0])) return false;
    const x = { d: Number(g[1]), m: Number(g[2]), y: g[3] ? Number(g[3].length === 2 ? '20' + g[3] : g[3]) : undefined };
    if (!valid(x.y ?? 2028, x.m, x.d)) return false; abs = x; due ||= !!g[0];
  });
  const relative = (pattern: string, f: (g: (string | undefined)[]) => ISO) => take(`(?:\\b(by|due)\\s+)?\\b(?:${pattern})`, (g) => { if (dated()) return false; rel = f(g.slice(1)); due ||= !!g[0]; });
  relative('day after tomorrow\\b', () => add(now.today, 2));
  relative('(?:today|tonight)\\b', () => now.today);
  relative('(?:tomorrow|tmrw|tmr|tmw)\\b', () => add(now.today, 1));
  relative('in\\s+(\\d{1,3}|an?|one|two|three|four|five|six)\\s+(day|week|month|year)s?\\b', (g) => {
    const n = toNum(g[0]!); return g[1] === 'day' ? add(now.today, n) : g[1] === 'week' ? add(now.today, 7 * n) : addMonths(now.today, g[1] === 'month' ? n : 12 * n);
  });
  relative('next week\\b', () => add(now.today, 7 - ((dow(now.today) + 6) % 7)));
  relative('next month\\b', () => addMonths(make(year(now.today), month(now.today), 1), 1));

  // weekdays: ranges, lists, then one
  take(`(?:\\b(every|on)\\s+)?\\b(${WD})\\s*(?:-|–|\\bto\\b)\\s*(${WD})`, (g) => {
    const a = wdNo(g[1]!); const n = (wdNo(g[2]!) - a + 7) % 7; if (n === 0) return false;
    if (repeat || start !== undefined || g[0] === 'every') rep('week', repeat?.every, Array.from({ length: n + 1 }, (_, i) => (a + i) % 7));
    else { rel = add(now.today, (a - dow(now.today) + 7) % 7); relEnd = add(rel, n); }
  });
  take(`(?:\\b(?:every|on)\\s+)?\\b${WD}(?:(?:\\s*(?:,|&|\\+|/|\\band\\b)\\s*|\\s+)(?:and\\s+)?${WD})+`, (_g, m) => {
    const days = [...new Set((m[0].match(new RegExp(`\\b${WD}`, 'g')) ?? []).map(wdNo))]; if (days.length < 2) return false;
    rep('week', repeat?.freq === 'week' ? repeat.every : 1, days);
  });
  take(`(?:\\b(next|this|on|every|by|due|coming)\\s+)?\\b(${WD})`, (g, m) => {
    const [pre, word] = g as [string | undefined, string]; const n = wdNo(word);
    if (!pre && /^(sun|sat|wed)$/.test(word)) {
      // also ordinary words: only a day when it sits where a date would
      if (/\b(the|a|an|in|of|my)\s+$/.test(before(m.index)) || !/^(\s*$|\s*\u0001|\s+(\d|for\b|morning\b|evening\b|night\b))/.test(after(m.index + m[0].length))) return false;
    }
    if (pre === 'every' || word.endsWith('days')) return rep('week', repeat?.every ?? 1, [...(repeat?.days ?? []), n]);
    if (dated()) return false;
    weekday = { n, next: pre === 'next' }; due ||= pre === 'by' || pre === 'due';
  });
  take('\\b(?:(by|due)|on)\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)\\b', (g) => {
    const n = Number(g[1]); if (dated() || n < 1 || n > 31) return false; monthDay = n; due ||= !!g[0];
  });

  // "daily standup" keeps its word; "walk daily 8am" does not
  take('\\b(daily|everyday|weekly|monthly|yearly|annually)\\b', (g, m) => {
    const w = g[0]!; if (repeat && repeat.freq !== 'month') return false;
    const freq = w === 'weekly' ? 'week' : w === 'monthly' ? 'month' : w === 'yearly' || w === 'annually' ? 'year' : 'day';
    if (!repeat) rep(freq);
    return !/^\s+(?!(?:at|on|from|until|till|for)\b)\p{L}/u.test(after(m.index + m[0].length));
  });

  // ---- resolve ------------------------------------------------------------
  const passed = start !== undefined && start < now.min;
  const soonest = passed ? add(now.today, 1) : now.today;
  let date: ISO | undefined; let endDate: ISO | undefined;
  if (abs && absEnd) {
    const y = abs.y ?? absEnd.y ?? year(now.today);
    let a = make(y, abs.m, abs.d); let b = make(absEnd.y ?? y, absEnd.m, absEnd.d);
    if (b < a && !absEnd.y) b = make(y + 1, absEnd.m, absEnd.d);
    if (b < now.today && !abs.y && !absEnd.y) { a = addMonths(a, 12); b = addMonths(b, 12); }
    date = a; endDate = b > a ? b : undefined;
  } else if (abs) date = onOrAfter(abs, now.today);
  else if (rel) { date = rel; endDate = relEnd; }
  else if (weekday) {
    date = add(now.today, (weekday.n - dow(now.today) + 7) % 7);
    if (date === now.today && (passed || weekday.next)) date = add(date, 7);
  } else if (monthDay) {
    for (let i = 0; i < 24 && !date; i++) {
      const first = addMonths(make(year(now.today), month(now.today), 1), i);
      if (valid(year(first), month(first), monthDay)) { const d = make(year(first), month(first), monthDay); if (d >= soonest) date = d; }
    }
  } else if (repeat || start !== undefined) date = soonest;
  if (repeat?.days?.length && date) for (let i = 0; i < 7 && !repeat.days.includes(dow(date)); i++) date = add(date, 1);
  if (repeat && endDate) { repeat.until = endDate; endDate = undefined; }
  if (date && spanDays && spanDays > 1 && !endDate) endDate = add(date, spanDays - 1);
  if (date && until !== undefined) {
    let u: ISO | undefined;
    if (typeof until === 'number') u = add(date, (until - dow(date) + 7) % 7);
    else if (typeof until === 'string') u = until;
    else if (until.d) u = onOrAfter(until, date);
    else { u = onOrAfter({ ...until, d: 1 }, make(year(date), month(date), 1)); if (u) u = add(addMonths(u, 1), -1); }
    if (repeat) repeat.until = u; else if (u && u > date) endDate = u;
  }

  if (start !== undefined && end === undefined && mins) end = start + mins;
  if (start !== undefined && end !== undefined && date) {
    if (end >= 1440 && end > start) { if (end > 1440) { endDate = add(date, Math.floor(end / 1440)); end %= 1440; } }
    else if (end <= start) { if (end === 0) end = 1440; else endDate = add(date, 1); }
    if (mins === undefined && !endDate) mins = end - start;
  }

  const title = raw.split('').map((c, i) => (gone[i] ? '\u0001' : c)).join('')
    .replace(/(\s*\u0001)+/g, ' ').replace(/\s+/g, ' ').replace(/\s+([,;:])/g, '$1').replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '');

  const chore = /^(buy|call|submit|pay|send|book|email|renew|file|fix|finish|order|pick up|return|clean|reply|post)\b/i.test(title);
  const event = !!repeat || (!due && (start !== undefined || !!endDate || (!!date && !chore && !pri)));

  const show = (d: ISO) => short(d) + (year(d) !== year(now.today) ? ` ${year(d)}` : '');
  const bits: string[] = [];
  if (repeat && date) bits.push(repeatWords(repeat, date));
  if (date) bits.push(endDate && diff(endDate, date) > 0 && start === undefined ? `${show(date)} to ${show(endDate)}` : (repeat ? 'from ' : due ? 'due ' : '') + show(date));
  if (repeat?.until) bits.push(`until ${dom(repeat.until)} ${mon3(month(repeat.until))}${year(repeat.until) !== year(now.today) ? ` ${year(repeat.until)}` : ''}`);
  if (start !== undefined) bits.push(end !== undefined ? `${clock(start, now.h24)} to ${clock(end, now.h24)}${endDate ? ' next day' : ''}` : clock(start, now.h24));
  if (mins && end === undefined) bits.push(`${mins} min`);
  if (pri) bits.push(['must do', 'should do', 'could do'][pri - 1]);
  if (catHint) bits.push(`#${catHint}`);

  return { kind: event ? 'event' : 'task', title, date, endDate, start, end, repeat, catHint, pri, mins, bits, dated: dated() };
}

/** The same reading, kept inside the planner's one year: "12 feb" typed in August means this February, not next year's. */
export function entryInYear(text: string, now: Parameters<typeof parseEntry>[1]): Parsed & { outside?: boolean } {
  const p = parseEntry(text, now); if (!p.date || inYear(p.date)) return p.endDate && !inYear(p.endDate) ? { ...p, endDate: LAST, bits: p.bits.map((b) => (b.includes(' to ') && b.startsWith(short(p.date!)) ? `${short(p.date!)} to ${short(LAST)}` : b)) } : p;
  const named = /\d\s*(?:st|nd|rd|th)?\s*(?:of\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d|\d\s*[/.]\s*\d/i.test(text) && !/\b20\d\d\b/.test(text);
  if (named) { const again = parseEntry(text, { ...now, today: FIRST, min: 0 }); if (again.date && inYear(again.date)) return again; }
  return { ...p, outside: true };
}

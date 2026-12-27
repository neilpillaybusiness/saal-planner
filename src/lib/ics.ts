/** Reading and writing .ics calendar files (RFC 5545), the subset real calendars use. */
import type { Event, Repeat } from '@/store/schema';
import { add, addMonths, daysInMonth, diff, dow, make, month, year, type ISO } from './date';
import { occurrences } from './recur';

type NewEvent = Omit<Event, 'u'>;
interface Prop { name: string; params: Record<string, string>; value: string }
interface Stamp { date: ISO; min?: number }

const DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const FREQ = { DAILY: 'day', WEEKLY: 'week', MONTHLY: 'month', YEARLY: 'year' } as const;

function readLine(line: string): Prop | undefined {
  const m = /^([A-Za-z0-9-]+)((?:;[A-Za-z0-9-]+=(?:"[^"]*"|[^;:"]*))*):(.*)$/.exec(line); if (!m) return undefined;
  const params: Record<string, string> = {};
  for (const p of m[2].matchAll(/;([A-Za-z0-9-]+)=("[^"]*"|[^;:"]*)/g)) params[p[1].toUpperCase()] = p[2].replace(/^"|"$/g, '');
  return { name: m[1].toUpperCase(), params, value: m[3] };
}
/** The top-level properties of every VEVENT. Nested alarms are ignored. */
function blocks(text: string): Prop[][] {
  const out: Prop[][] = []; let cur: Prop[] | undefined; let depth = 0;
  for (const line of text.replace(/\r\n?/g, '\n').replace(/\n[ \t]/g, '').split('\n')) {
    const p = readLine(line); if (!p) continue;
    const v = p.value.trim().toUpperCase();
    if (p.name === 'BEGIN') { if (cur) depth++; else if (v === 'VEVENT') cur = []; }
    else if (p.name === 'END') { if (cur && depth) depth--; else if (cur && v === 'VEVENT') { out.push(cur); cur = undefined; } }
    else if (cur && !depth) cur.push(p);
  }
  return out;
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Wall-clock time in a named zone to the instant it happens. */
function zoned(y: number, m: number, d: number, h: number, mi: number, zone: string): number {
  const fmt = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const want = Date.UTC(y, m - 1, d, h, mi);
  const wall = (t: number) => { const p = Object.fromEntries(fmt.formatToParts(t).map((x) => [x.type, Number(x.value)])); return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute); };
  let t = want - (wall(want) - want); t = want - (wall(t) - t); return t;
}
const local = (t: number): Stamp => { const d = new Date(t); return { date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`, min: d.getHours() * 60 + d.getMinutes() }; };

/** A DATE or DATE-TIME value as a local day and minute. Unknown zones are read as local time. */
function stamp(value: string, params: Record<string, string> = {}): Stamp | undefined {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?$/.exec(value.trim()); if (!m) return undefined;
  const [y, mo, d, h, mi] = [1, 2, 3, 4, 5].map((i) => Number(m[i]));
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return undefined;
  if (m[4] === undefined) return { date: make(y, mo, d) };
  if (h > 23 || mi > 59) return undefined;
  if (m[7]) return local(Date.UTC(y, mo - 1, d, h, mi));
  if (params.TZID) { try { return local(zoned(y, mo, d, h, mi, params.TZID)); } catch { /* not an IANA name */ } }
  return { date: make(y, mo, d), min: h * 60 + mi };
}
/** Days and minutes of a DURATION such as P1DT2H30M. */
function span(value: string): { days: number; min: number } | undefined {
  const m = /^\+?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:\d+S)?)?$/.exec(value.trim()); if (!m) return undefined;
  const n = (i: number) => Number(m[i] ?? 0); return { days: n(1) * 7 + n(2), min: n(3) * 60 + n(4) };
}
const unescape = (v: string) => v.replace(/\\([\\;,nN])/g, (_, c: string) => (c === 'n' || c === 'N' ? '\n' : c)).trim();
const hash = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };

function when(props: Prop[]): { date: ISO; endDate?: ISO; start?: number; end?: number; shift: number } | undefined {
  const get = (n: string) => props.find((p) => p.name === n);
  const ds = get('DTSTART'); if (!ds) return undefined;
  const a = stamp(ds.value, ds.params); if (!a) return undefined;
  // days the date moved when converted to local time, so weekly day picks can move with it
  const raw = ds.value.slice(0, 8); const shift = diff(a.date, make(Number(raw.slice(0, 4)), Number(raw.slice(4, 6)), Number(raw.slice(6, 8))));
  const de = get('DTEND'); let b = de ? stamp(de.value, de.params) : undefined;
  const dur = !b && get('DURATION') ? span(get('DURATION')!.value) : undefined;
  if (dur) { const total = (a.min ?? 0) + dur.min; b = { date: add(a.date, dur.days + Math.floor(total / 1440)), min: a.min === undefined ? undefined : total % 1440 }; }
  if (a.min === undefined) {
    const last = b ? add(b.date, -1) : a.date; // DTEND of an all-day event is the day after
    return { date: a.date, endDate: last > a.date ? last : undefined, shift };
  }
  if (!b || b.min === undefined || b.date < a.date || (b.date === a.date && b.min <= a.min)) return { date: a.date, start: a.min, shift };
  if (b.date === a.date) return { date: a.date, start: a.min, end: b.min, shift };
  if (b.min === 0 && b.date === add(a.date, 1)) return { date: a.date, start: a.min, end: 1440, shift };
  return { date: a.date, endDate: b.min === 0 ? add(b.date, -1) : b.date, start: a.min, end: b.min === 0 ? 1440 : b.min, shift };
}

/** Dates for rules such as "second Monday of the month", which the planner cannot store as one repeat. */
function nthDates(first: ISO, byday: string[], every: number, until: ISO, max: number): ISO[] {
  const picks = byday.map((x) => /^([+-]?\d)(SU|MO|TU|WE|TH|FR|SA)$/.exec(x)).filter((x) => !!x);
  const out: ISO[] = [first];
  for (let i = 0; out.length < max && i < 600; i += every) {
    const m1 = addMonths(make(year(first), month(first), 1), i); if (m1 > until) break;
    const len = daysInMonth(year(m1), month(m1));
    const found = picks.map((p) => {
      const n = Number(p[1]); const wd = DAYS.indexOf(p[2]);
      const d = n > 0 ? 1 + ((wd - dow(m1) + 7) % 7) + (n - 1) * 7 : len - ((dow(add(m1, len - 1)) - wd + 7) % 7) + (n + 1) * 7;
      return d >= 1 && d <= len ? add(m1, d - 1) : undefined;
    }).filter((d): d is ISO => !!d && d > first && d <= until).sort();
    out.push(...found);
  }
  return out.slice(0, max);
}

function rule(value: string, base: NewEvent, shift: number): { repeat?: Repeat; dates?: ISO[] } {
  const r = Object.fromEntries(value.toUpperCase().split(';').map((x) => x.split('=')));
  const freq = FREQ[r.FREQ as keyof typeof FREQ]; if (!freq) return {};
  const every = Math.min(1000, Math.max(1, Math.floor(Number(r.INTERVAL)) || 1)); const byday: string[] = r.BYDAY ? r.BYDAY.split(',') : [];
  const count = r.COUNT ? Math.min(Math.max(1, Number(r.COUNT) || 1), 3000) : undefined;
  let until = r.UNTIL ? stamp(r.UNTIL)?.date : undefined;

  if ((freq === 'month' || freq === 'year') && byday.some((x) => /\d/.test(x))) return { dates: nthDates(base.date, byday, freq === 'year' ? every * 12 : every, until ?? add(base.date, 365 * (freq === 'year' ? 6 : 3)), count ?? 500) };

  const days = byday.map((x) => DAYS.indexOf(x.slice(-2))).filter((x) => x >= 0).map((x) => (x + shift + 7) % 7);
  let repeat: Repeat = { freq, every };
  if (days.length && (freq === 'week' || (freq === 'day' && every === 1))) repeat = { freq: 'week', every, days };
  if (count) {
    const perStep = { day: 1, week: 7, month: 62, year: 1470 }[repeat.freq];
    const all = occurrences([{ ...base, u: 0, repeat, endDate: undefined }], base.date, add(base.date, count * every * perStep + 7));
    until = all[Math.min(count, all.length) - 1]?.date ?? base.date;
  }
  return { repeat: until ? { ...repeat, until } : repeat };
}

/** Events in an .ics file. Junk lines and broken events are skipped, never thrown. */
export function parseICS(text: string, catId: string, feedId?: string): NewEvent[] {
  const out = new Map<string, NewEvent>(); const overrides: { uid: string; at: ISO; ev?: NewEvent }[] = [];
  for (const props of blocks(text)) {
    const get = (n: string) => props.find((p) => p.name === n);
    const text_ = (n: string) => { const v = get(n)?.value; return v ? unescape(v) : ''; };
    const t = when(props); if (!t) continue;
    const { shift, ...times } = t;
    const given = get('UID')?.value.trim() ?? ''; const uid = given && given !== '@saal' && given.length <= 80 ? given : hash(given.length > 80 ? given : `${text_('SUMMARY')}|${get('DTSTART')!.value}`);
    // Our own exports keep their ids, so importing a backup copy updates instead of duplicating.
    const id = !feedId && uid.endsWith('@saal') ? uid.slice(0, -5) : `ics-${uid}`;
    const ev: NewEvent = { id, title: text_('SUMMARY') || 'Untitled', ...times, cat: catId };
    if (ev.endDate === undefined) delete ev.endDate;
    if (text_('LOCATION')) ev.place = text_('LOCATION');
    if (text_('DESCRIPTION')) ev.note = text_('DESCRIPTION');
    if (feedId) ev.feed = feedId;
    const cancelled = get('STATUS')?.value.trim().toUpperCase() === 'CANCELLED';
    const rid = get('RECURRENCE-ID');
    if (rid) {
      const at = stamp(rid.value, rid.params)?.date;
      if (at) overrides.push({ uid: id, at, ev: cancelled ? undefined : { ...ev, id: `${id}-${at.replaceAll('-', '')}` } });
      continue;
    }
    if (cancelled) continue;
    const rr = get('RRULE'); const made = rr ? rule(rr.value, ev, shift) : {};
    const except = props.filter((p) => p.name === 'EXDATE').flatMap((p) => p.value.split(',').map((v) => stamp(v, p.params)?.date)).filter((d): d is ISO => !!d);
    if (made.dates) {
      const len = ev.endDate ? diff(ev.endDate, ev.date) : 0;
      for (const d of made.dates) if (!except.includes(d)) { const k = `${id}-${d.replaceAll('-', '')}`; out.set(k, { ...ev, id: k, date: d, ...(len ? { endDate: add(d, len) } : {}) }); }
    } else out.set(id, made.repeat ? { ...ev, repeat: except.length ? { ...made.repeat, except } : made.repeat } : ev);
  }
  for (const o of overrides) {
    const master = out.get(o.uid);
    if (master?.repeat) out.set(o.uid, { ...master, repeat: { ...master.repeat, except: [...new Set([...(master.repeat.except ?? []), o.at])] } });
    else out.delete(`${o.uid}-${o.at.replaceAll('-', '')}`);
    if (o.ev) out.set(o.ev.id, o.ev);
  }
  return [...out.values()];
}

const esc = (v: string) => v.replace(/\\/g, '\\\\').replace(/\r?\n|\r/g, '\\n').replace(/([;,])/g, '\\$1');
const day = (d: ISO) => d.replaceAll('-', '');
const clockStamp = (d: ISO, min: number) => (min >= 1440 ? `${day(add(d, 1))}T000000` : `${day(d)}T${pad(Math.floor(min / 60))}${pad(min % 60)}00`);
/** Lines may be at most 75 bytes; longer ones continue on a line that starts with a space. */
function fold(line: string): string {
  const enc = new TextEncoder(); let out = ''; let size = 0;
  for (const ch of line) { const n = enc.encode(ch).length; if (size + n > 75) { out += '\r\n '; size = 1; } out += ch; size += n; }
  return out;
}

export function toICS(events: Event[], name: string): string {
  const now = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Saal//Planner//EN', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(name)}`];
  for (const e of events) {
    const timed = e.start !== undefined; const param = timed ? '' : ';VALUE=DATE';
    const at = (d: ISO) => (timed ? clockStamp(d, e.start!) : day(d));
    lines.push('BEGIN:VEVENT', `UID:${e.id.startsWith('ics-') ? e.id.slice(4) : `${e.id}@saal`}`, `DTSTAMP:${now}`, `DTSTART${param}:${at(e.date)}`);
    if (!timed) lines.push(`DTEND;VALUE=DATE:${day(add(e.endDate ?? e.date, 1))}`);
    else if (e.end !== undefined) lines.push(`DTEND:${clockStamp(e.endDate ?? e.date, e.end)}`);
    const r = e.repeat;
    if (r) {
      const parts = [`FREQ=${{ day: 'DAILY', week: 'WEEKLY', month: 'MONTHLY', year: 'YEARLY' }[r.freq]}`];
      if (r.every > 1) parts.push(`INTERVAL=${r.every}`);
      if (r.freq === 'week' && r.days?.length) parts.push(`BYDAY=${r.days.map((d) => DAYS[d]).join(',')}`);
      // UNTIL must be the same kind of value as DTSTART
      if (r.until) parts.push(`UNTIL=${timed ? `${day(r.until)}T235959` : day(r.until)}`);
      lines.push(`RRULE:${parts.join(';')}`);
      // For monthly and yearly on the 29th to 31st, RFC and planner both skip months without that day.
      if (r.except?.length) lines.push(`EXDATE${param}:${r.except.map(at).join(',')}`);
    }
    lines.push(`SUMMARY:${esc(e.title)}`);
    if (e.place) lines.push(`LOCATION:${esc(e.place)}`);
    if (e.note) lines.push(`DESCRIPTION:${esc(e.note)}`);
    lines.push('END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}

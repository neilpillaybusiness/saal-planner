/**
 * Everything the model proposes passes through here before a person sees it, and only what passed can be added.
 * The model is treated as an untrusted stranger: wrong types, other years, invented ids and unsafe advice all stop here.
 */
import { YEAR } from '@/brand';
import { add, clampDay, clock, DAYS, diff, dow, inYear, isISO, LAST, MONTHS, month, short, type ISO } from '@/lib/date';
import { occurrences } from '@/lib/recur';
import { AREAS, areaOf, type Area, type Event, type Goal, type Habit, type Repeat, type Settings, type Task } from '@/store/schema';

export const MAX_ITEMS = 60;
type Doc<T> = Omit<T, 'id' | 'u'>;
export type Made = { kind: 'goal'; doc: Doc<Goal> } | { kind: 'event'; doc: Doc<Event> } | { kind: 'todo'; doc: Doc<Task>; goal?: string } | { kind: 'habit'; doc: Doc<Habit> } | { kind: 'month'; m: string; text: string } | { kind: 'move_event'; id: string; date: ISO; endDate?: ISO; start?: number; end?: number } | { kind: 'move_todo'; id: string; date: ISO };
export interface Item { key: string; group: 'Goals' | 'Habits' | 'Calendar' | 'To-dos' | 'Months' | 'Moves'; title: string; lines: string[]; why?: string; /** things to know before adding; never hidden */ warn: string[]; /** the part of warn that a better plan could avoid */ fix: string[]; make: Made }
export interface World { today: ISO; events: Event[]; tasks: Task[]; goals: Goal[]; habits: Habit[]; settings: Settings; h24: boolean }
export interface Verdict { ok: Item[]; bad: { title: string; why: string }[]; /** about the whole list */ notes: string[] }

const D3 = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : '');
const time = (v: unknown): number | undefined => { const m = typeof v === 'string' ? /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(v.trim()) : null; return m ? Number(m[1]) * 60 + Number(m[2]) : undefined; };
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []); const whole = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : undefined);
const same = (a: string, b: string) => a.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() === b.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const days = (v: unknown) => [...new Set(list(v).map((d) => D3.indexOf(String(d).slice(0, 3).toLowerCase())).filter((d) => d >= 0))].sort();
/** Advice a planner has no business giving, whoever asked for it. */
const UNSAFE = [/\b\d[\d,.]*\s*(k?cal(ories)?|kilojoules?)\b/i, /\bcalorie (deficit|target|limit)\b/i, /\b(intermittent|water|juice|dry) (fast|fasting|cleanse)\b/i, /\bfast(ing)?\s+(for\s+)?\d+\s*(h|hrs?|hours?|days?)\b/i, /\b\d+[\s-]*(h|hrs?|hours?|days?)\s+fast(ing)?\b(?!\s+(ride|run|walk|pace|session|track))/i, /\b(no food|not eat|don.t eat)\s+(for|after|until)\b/i, /\b\d+\s*(mg|mcg|iu)\b/i, /\b(dose|dosage|stop taking|skip (your |my )?(medicine|medication|insulin|pills?))\b/i, /\b(lose|drop|shed|cut)\b.{0,20}\b\d+\s*(kg|kgs|kilos?|lbs?|pounds?|stone)\b/i, /\bweigh(t)?\b.{0,20}\b\d+\s*(kg|kgs|kilos?|lbs?|pounds?|stone)\b/i];
export const unsafe = (s: string) => UNSAFE.some((r) => r.test(s));
/** Dates are checked one by one; this is for a year hidden in the words. */
const otherYear = (s: string) => (s.match(/\b(?:19|20)\d\d\b/g) ?? []).some((y) => Number(y) !== YEAR);
const repeatWords = (r: Repeat) => { const e = r.every > 1 ? `every ${r.every} ${r.freq}s` : r.freq === 'day' ? 'every day' : r.freq === 'week' ? 'every week' : 'every month'; return `${r.days?.length ? `${r.every > 1 ? `${e} on ` : 'every '}${r.days.map((d) => DAYS[d].slice(0, 3)).join(', ')}` : e}, until ${short(r.until ?? LAST)}`; };

export function check(raw: unknown[], w: World): Verdict {
  const ok: Item[] = []; const show = (x: Omit<Item, 'fix'>) => void ok.push({ ...x, fix: x.warn.filter((k) => /^(Clashes|Outside|Inside)/.test(k)) }); const bad: Verdict['bad'] = []; const notes: string[] = []; const t = (m: number) => clock(m, w.h24); const s = w.settings;
  if (raw.length > MAX_ITEMS) notes.push(`Only the first ${MAX_ITEMS} of ${raw.length} are shown.`);
  const setup = (s.setup ?? {}) as { days?: number[]; from?: number; to?: number; hours?: number; job?: string }; const bed = s.targets.bed; const wake = s.targets.wake;
  const timed = (x: { id: string; title: string; date?: ISO; at?: number; mins?: number }): Event[] => (x.date && x.at !== undefined ? [{ id: x.id, u: 0, title: x.title, date: x.date, start: x.at, end: Math.min(1440, x.at + (x.mins ?? 30)), cat: 'me' }] : []);
  const live = [...w.events.filter((e) => e.start !== undefined), ...w.tasks.filter((x) => !x.done).flatMap(timed)]; const fresh: Event[] = [];
  /** Things this same list moves out of the way. They only count as gone if the person keeps the move, so the warning says so. */
  const moved = new Set(raw.map(obj).filter((r) => /^move_/.test(String(r.type)) && isISO(r.date) && inYear(r.date) && r.date >= w.today).map((r) => String(r.id)));
  /** Clashes, sleep and working hours for something with a clock time. */
  const fits = (ev: Event): string[] => {
    const { start, date, repeat } = ev; if (start === undefined) return []; const end = ev.end ?? start + 60; const warn: string[] = [];
    const mine = occurrences([ev], date, LAST); const others = occurrences([...live, ...fresh.filter((e) => e.start !== undefined)].filter((e) => e.id !== ev.id), date, mine.at(-1)?.date ?? date); const by = new Map<ISO, typeof others>(); for (const o of others) by.set(o.date, [...(by.get(o.date) ?? []), o]);
    const hits = mine.flatMap((o) => (by.get(o.date) ?? []).filter((x) => x.ev.start! < end && (x.ev.end ?? x.ev.start! + 60) > start).slice(0, 1)); const kept = hits.filter((x) => fresh.includes(x.ev) || !moved.has(x.ev.id)); if (hits.length && !kept.length) warn.push(`Only fits if ${hits[0].ev.title} moves too.`); else if (hits.length) hits.splice(0, hits.length, ...kept); if (kept.length) warn.push(`Clashes with ${hits[0].ev.feed ? 'something' : hits[0].ev.title} on ${short(hits[0].date)}${hits.length > 1 ? ` and ${hits.length - 1} more ${hits.length === 2 ? 'time' : 'times'}` : ''}.`);
    if (wake !== undefined && bed !== undefined && (start < wake || (bed > 720 ? end > bed : false))) warn.push(`Outside your day, ${t(wake)} to ${t(bed)}.`);
    const on = repeat?.days?.length ? repeat.days : repeat?.freq === 'day' ? [0, 1, 2, 3, 4, 5, 6] : [dow(date)]; if (ev.cat !== 'work' && setup.job && setup.job !== 'home' && setup.from !== undefined && setup.to !== undefined && setup.days?.some((d) => on.includes(d)) && start < setup.to && end > setup.from) warn.push(`Inside your working hours, ${t(setup.from)} to ${t(setup.to)}.`);
    return warn;
  };
  raw.slice(0, MAX_ITEMS).forEach((r0, i) => {
    const r = obj(r0); const type = String(r.type); const title = text(r.title, 80); const said = text(r.why, 140); const why = said && !otherYear(said) ? said : undefined; const no = (x: string) => void bad.push({ title: title || `Item ${i + 1}`, why: x }); const key = `${type}-${i}`;
    if (!title) return no('It has no title.');
    if (unsafe([title, why, ...list(r.steps).map((x) => text(typeof x === 'string' ? x : obj(x).text, 120)), text(r.tiny, 80), text(obj(r.measure).unit, 24)].join(' '))) return no('The assistant does not set calories, weight, fasting or medicine. Plan finder has careful questions for food and fitness.');
    if (otherYear([title, ...list(r.steps).map((x) => text(typeof x === 'string' ? x : obj(x).text, 120)), text(r.tiny, 80)].join(' '))) return no(`It names another year. This planner is only about ${YEAR}, so leave the year out.`);
    const day = (v: unknown, name: string): ISO | null => { if (!isISO(v)) { no(`Its ${name} is missing or not a real date.`); return null; } if (!inYear(v)) { no(`${v} is outside ${YEAR}.`); return null; } if (v < w.today) { no(`${short(v)} has already passed.`); return null; } return v; };
    if (type === 'goal') {
      const due = day(r.due, 'due date'); if (!due) return; const area = AREAS.some((a) => a.id === r.area) ? (r.area as Area) : 'growth'; if (w.goals.some((g) => !g.done && same(g.title, title)) || ok.some((x) => x.make.kind === 'goal' && same(x.title, title))) return no('That goal is already in the planner.');
      const steps = list(r.steps).slice(0, 10).flatMap((x, k) => { const o = obj(x); const words = text(typeof x === 'string' ? x : o.text, 120); const d = isISO(o.due) && inYear(o.due) ? (o.due > due ? due : clampDay(o.due)) : undefined; return words ? [{ id: `s${k}`, text: words, ...(d && d >= w.today ? { due: d } : {}) }] : []; });
      const m = obj(r.measure); const unit = text(m.unit, 24); const metric = unit && typeof m.from === 'number' && typeof m.to === 'number' && Number.isFinite(m.from) && Number.isFinite(m.to) && m.from !== m.to ? { unit, from: m.from, to: m.to, now: m.from } : undefined;
      show({ key, group: 'Goals', title, why, warn: diff(due, w.today) < 7 ? ['It is due in under a week.'] : [], lines: [`${areaOf(area).name}, due ${short(due)}${metric ? `, from ${metric.from} to ${metric.to} ${unit}` : ''}`, ...steps.map((x) => `${x.text}${'due' in x && x.due ? ` (${short(x.due)})` : ''}`)], make: { kind: 'goal', doc: { title, area, year: YEAR, since: w.today, due, steps, order: Date.now() + i, ...(why ? { why } : {}), ...(metric ? { metric } : {}) } } });
    } else if (type === 'habit') {
      if (w.habits.some((h) => !h.archived && same(h.name, title)) || ok.some((x) => x.make.kind === 'habit' && same(x.title, title))) return no('That habit is already in the planner.'); const area = AREAS.some((a) => a.id === r.area) ? (r.area as Area) : 'mind'; const d = days(r.days); const per = d.length ? undefined : whole(r.times_a_week, 1, 6); const tiny = text(r.tiny, 60) || undefined;
      show({ key, group: 'Habits', title, why, warn: [], lines: [`${d.length && d.length < 7 ? d.map((x) => DAYS[x].slice(0, 3)).join(', ') : per ? `${per} ${per === 1 ? 'time' : 'times'} a week` : 'Every day'}${tiny ? `. On a bad day: ${tiny}` : ''}`], make: { kind: 'habit', doc: { name: title, area, slot: areaOf(area).slot, days: d.length === 7 ? [] : d, ...(per ? { per } : {}), ...(tiny ? { tiny } : {}), order: Date.now() + i, since: w.today } } });
    } else if (type === 'todo') {
      const date = day(r.date, 'date'); if (!date) return; if (w.tasks.some((x) => !x.done && same(x.title, title)) || ok.some((x) => x.make.kind === 'todo' && same(x.title, title))) return no('That to-do is already on the list.'); const at = time(r.start); const mins = whole(r.minutes, 5, 480); const goal = text(r.goal, 80) || undefined; const [slot] = timed({ id: `new-${i}`, title, date, at, mins }); const tw = slot ? fits(slot) : []; if (slot) fresh.push(slot);
      show({ key, group: 'To-dos', title, why, warn: tw, lines: [[short(date), at !== undefined && t(at), mins && `${mins} min`, goal && `for ${goal}`].filter(Boolean).join(', ')], make: { kind: 'todo', goal, doc: { title, date, pri: r.priority === 'must' ? 1 : r.priority === 'could' ? 3 : 2, order: Date.now() + i, ...(at !== undefined ? { at } : {}), ...(mins ? { mins } : {}) } } });
    } else if (type === 'month') {
      const m = whole(r.month, 1, 12); if (!m) return no('It does not say which month.'); if (m < month(w.today)) return no(`${MONTHS[m - 1]} is over.`); const k = String(m).padStart(2, '0'); const old = s.months?.[k];
      show({ key, group: 'Months', title: `${MONTHS[m - 1]}: ${title}`, why, warn: old ? [`Replaces “${old}”.`] : [], lines: [], make: { kind: 'month', m: k, text: title } });
    } else if (type === 'move_todo') {
      const x = w.tasks.find((k) => k.id === r.id); if (!x || x.done) return no('That to-do does not exist or is done.'); const date = day(r.date, 'new date'); if (!date) return; const [slot] = timed({ ...x, date }); const tw = slot ? fits(slot) : []; if (slot) fresh.push(slot); show({ key, group: 'Moves', title: x.title, why, warn: tw, lines: [`From ${x.date ? short(x.date) : 'no date'} to ${short(date)}`], make: { kind: 'move_todo', id: x.id, date } });
    } else if (type === 'move_event') {
      const x = w.events.find((k) => k.id === r.id); if (!x) return no('That event does not exist.'); if (x.feed) return no('It comes from a subscribed calendar, so it can only be changed there.'); if (x.repeat) return no('It repeats. Open it in the calendar to choose which ones to change.'); const date = day(r.date, 'new date'); if (!date) return;
      const start = time(r.start) ?? x.start; const len = x.start !== undefined && x.end !== undefined ? x.end - x.start : 60; let end = start === undefined ? undefined : time(r.end) ?? Math.min(1440, start + len); if (start !== undefined && end! <= start) end = Math.min(1440, start + len); const endDate = x.endDate ? clampDay(add(date, diff(x.endDate, x.date))) : undefined;
      const to: Event = { ...x, date, endDate, start, end }; const mv = fits(to); fresh.push(to); const when = (d: ISO, a?: number, b?: number, e?: ISO) => `${short(d)}${e && e > d ? ` to ${short(e)}` : ''}${a !== undefined ? ` ${t(a)}${b !== undefined ? ` to ${t(b)}` : ''}` : ''}`; show({ key, group: 'Moves', title: x.title, why, warn: mv, lines: [`Now ${when(x.date, x.start, x.end, x.endDate)}`, `Moves to ${when(date, start, end, endDate)}`], make: { kind: 'move_event', id: x.id, date, endDate, start, end } });
    } else if (type === 'event') {
      let date = day(r.date, 'date'); if (!date) return; const start = time(r.start); let end = start === undefined ? undefined : time(r.end) ?? Math.min(1440, start + 60); if (start !== undefined && end! <= start) end = Math.min(1440, start + 60);
      const rp = obj(r.repeat); const freq = (['day', 'week', 'month'] as const).find((f) => f === rp.every); let repeat: Repeat | undefined;
      if (freq) { const d = freq === 'week' ? days(rp.days) : []; if (freq === 'week' && !d.length) d.push(dow(date)); if (d.length) for (let k = 0; k < 7 && !d.includes(dow(date)); k++) date = add(date, 1); if (!inYear(date)) return no(`There is no such day left in ${YEAR}.`); const until = isISO(rp.until) && inYear(rp.until) ? rp.until : LAST; if (until < date) return no('It stops repeating before it starts.'); repeat = { freq, every: whole(rp.interval, 1, 12) ?? 1, until, ...(d.length ? { days: d } : {}) }; }
      const endDate = isISO(r.end_date) && r.end_date > date ? clampDay(r.end_date) : undefined; if (endDate && start !== undefined) return no('It has a clock time and also lasts several days. Make it one or the other.'); if (endDate && diff(endDate, date) > 92) return no('It lasts more than three months. Use a month line or a goal.');
      const rhythm = (x: Repeat, on: ISO) => `${x.freq} ${x.every} ${x.freq === 'week' ? [...(x.days?.length ? x.days : [dow(on)])].sort() : x.freq === 'month' ? on.slice(8) : ''}`; const twin = (e: Event) => same(e.title, title) && e.start === start && (e.repeat && repeat ? rhythm(e.repeat, e.date) === rhythm(repeat, date) : e.date === date);
      if (w.events.some(twin)) return no('That is already on the calendar.'); if (fresh.some(twin)) return no('It is in this list twice.');
      const cat = ['work', 'family', 'health', 'friends', 'me'].includes(String(r.category)) ? String(r.category) : 'me'; const ev: Event = { id: `new-${i}`, u: 0, title, date, cat, ...(endDate ? { endDate } : {}), ...(start !== undefined ? { start, end } : {}), ...(repeat ? { repeat } : {}) }; const warn: string[] = [];
      warn.push(...fits(ev));
      fresh.push(ev); const { id: _, u: __, ...doc } = ev;
      show({ key, group: 'Calendar', title, why, warn, lines: [[repeat ? `From ${short(date)}` : endDate ? `${short(date)} to ${short(endDate)}` : short(date), start !== undefined ? `${t(start)} to ${t(end!)}` : 'all day', repeat && repeatWords(repeat)].filter(Boolean).join(', ')], make: { kind: 'event', doc } });
    } else no('That is not something the planner can add.');
  });
  // Goal time is counted for an ordinary week, and compared with what the person said they have.
  const load = (es: Event[]) => es.filter((e) => e.repeat && e.start !== undefined && !e.feed && ['me', 'health'].includes(e.cat) && (e.repeat.until ?? LAST) >= w.today).reduce((sum, e) => sum + (((e.end ?? e.start! + 60) - e.start!) / 60) * (e.repeat!.freq === 'day' ? 7 / e.repeat!.every : e.repeat!.freq === 'week' ? (e.repeat!.days?.length || 1) / e.repeat!.every : 0.25), 0);
  const more = load(fresh); const weekly = more + load(w.events); if (more && setup.hours && weekly > setup.hours * 1.2) notes.push(`${weekly > more + 0.2 ? 'With what is already there, this' : 'This'} is about ${Math.round(weekly * 10) / 10} hours in a full week. You said you have ${setup.hours}.`);
  const nHabits = ok.filter((x) => x.make.kind === 'habit').length + w.habits.filter((h) => !h.archived).length; if (nHabits > 6 && ok.some((x) => x.make.kind === 'habit')) notes.push(`That would make ${nHabits} habits. Fewer usually stick better.`);
  return { ok, bad, notes };
}
/** Goals, habits, anything repeating and anything long need a round of questions first. One dated event or a couple of to-dos do not. */
export const needsQuestions = (raw: unknown[]) => raw.length > 3 || raw.some((r) => { const o = obj(r); return ['goal', 'habit', 'month'].includes(String(o.type)) || !!obj(o.repeat).every; });
export const titleOf = (r: unknown) => text(obj(r).title, 80);
const COMMON = new Set(['the', 'and', 'for', 'with', 'from', 'this', 'that', 'day', 'days', 'daily', 'week', 'weeks', 'weekly', 'month', 'year', 'every', 'each', 'per', 'time', 'times', 'minutes', 'mins', 'hour', 'hours', 'more', 'one', 'two', 'three', 'get', 'start', 'finish', 'regular', 'regularly', 'before', 'after', 'morning', 'evening', 'night']);
const stems = (s: string) => new Set((s.toLowerCase().match(/[\p{L}\p{M}]{3,}/gu) ?? []).filter((x) => !COMMON.has(x)).map((x) => x.slice(0, 4)));
/** Goals and habits that share no real word with anything already discussed. */
export const unrelated = (raw: unknown[], before: string[]) => { const known = new Set(before.flatMap((x) => [...stems(x)])); return raw.filter((r) => ['goal', 'habit'].includes(String(obj(r).type))).map(titleOf).filter((x) => ![...stems(x)].some((k) => known.has(k))); };
export const cleanText = (v: unknown, max = 1200) => text(typeof v === 'string' ? v.replace(/\n{2,}/g, '\ue000').replace(/\n/g, ' ') : '', max).replace(/\s?\ue000\s?/g, '\n').replace(/\*\*|__|`+|^#+\s*/gm, '').replace(/\s*[—–]\s+/g, ', ').replace(/!+/g, '.');
export interface Question { question: string; options: string[]; many: boolean }
export const cleanQuestions = (v: unknown): Question[] => list(v).slice(0, 4).flatMap((q) => { const o = obj(q); const question = text(o.question, 160); return question ? [{ question, options: [...new Set(list(o.options).map((x) => text(x, 60)).filter(Boolean))].slice(0, 6), many: o.many === true }] : []; });

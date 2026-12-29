import { clampDay, clock, DAYS, daysToGo, diff, isISO, inYear, LAST, phase, today } from '@/lib/date';
import { occurrences } from '@/lib/recur';
import { areaOf } from '@/store/schema';
import { act, getAll, getOne, getSettings, patch, put, setSettings } from '@/store/store';
import type { AiConfig } from './config';
import type { Item, Made, World } from './guard';

export const world = (): World => ({ today: today(), events: getAll('events'), tasks: getAll('tasks'), goals: getAll('goals'), habits: getAll('habits'), settings: getSettings(), h24: getSettings().h24 });
const hm = (m?: number) => (m === undefined ? undefined : clock(m, true)); const d3 = (d: number) => DAYS[d].slice(0, 3).toLowerCase();
/** Only what the person agreed to share, and never their name, money, body, journal, notes or cycle. */
export function briefing(share: AiConfig['share']): Record<string, unknown> {
  const w = world(); const s = w.settings; const a = (s.setup ?? {}) as Record<string, any>; const p = phase();
  return {
    planner_day: w.today, weekday: DAYS[new Date(`${w.today}T12:00:00Z`).getUTCDay()], ...(p === 'before' ? { note: `The year has not started. ${daysToGo()} days to go. Planning is open, logging is not.` } : p === 'after' ? { note: 'The year is over. Only looking back makes sense.' } : {}),
    day: { up: hm(s.targets.wake), bed: hm(s.targets.bed), ...(a.job && a.job !== 'home' && a.from !== undefined ? { works: { days: (a.days as number[] ?? []).map(d3), from: hm(a.from), to: hm(a.to) } } : {}) },
    ...(a.hours ? { setup_answers: { matters_this_year: a.areas, free_hours_a_week: a.hours, best_time: a.best, scores_out_of_10: a.scores, last_planner_failed_because: ({ toomuch: 'too much to fill in', forgot: 'forgot about it', guilt: 'it made them feel bad', life: 'life got in the way' } as Record<string, string>)[a.before] } } : {}),
    months: s.months ?? {},
    ...(share.goals ? { goals: w.goals.filter((g) => !g.done).slice(0, 25).map((g) => ({ title: g.title, area: areaOf(g.area).name, due: g.due, steps_open: g.steps.filter((x) => !x.done).map((x) => x.text).slice(0, 8), steps_done: g.steps.filter((x) => x.done).length })) } : { goals: 'not shared' }),
    ...(share.habits ? { habits: w.habits.filter((h) => !h.archived).slice(0, 25).map((h) => ({ name: h.name, days: h.days.length ? h.days.map(d3) : h.per ? `${h.per} a week` : 'daily' })) } : { habits: 'not shared' }),
    ...(share.calendar ? { every_week: w.events.filter((e) => e.repeat && e.repeat.freq !== 'year' && (e.repeat.until ?? LAST) >= w.today).slice(0, 40).map((e) => ({ title: e.feed ? 'Busy' : e.title, days: e.repeat!.days?.map(d3), every: e.repeat!.freq, start: hm(e.start), end: hm(e.end), until: e.repeat!.until })), one_offs: occurrences(w.events.filter((e) => !e.repeat || e.repeat.freq === 'year'), w.today, LAST).slice(0, 80).map((o) => ({ title: o.ev.feed ? 'Busy' : o.ev.title, date: o.date, ...(o.end > o.date ? { to: o.end } : {}), start: hm(o.ev.start) })) } : { calendar: 'not shared' }),
  };
}
export function lookAt(from: unknown, to: unknown, share: AiConfig['share']): { output: string; error?: boolean } {
  if (!share.calendar) return { output: 'The person has not shared their calendar. Ask them about their week instead.', error: true };
  if (!isISO(from) || !isISO(to) || to < from) return { output: 'Give two real dates, the earlier one first, as YYYY-MM-DD.', error: true };
  const a = clampDay(from); const b = clampDay(to); if (!inYear(from) && !inYear(to)) return { output: 'Those dates are outside the planner’s year.', error: true };
  const w = world(); const ev = occurrences(w.events, a, b); const cut = ev.length > 200;
  return { output: JSON.stringify({ from: a, to: b, days: diff(b, a) + 1, events: ev.slice(0, 200).map((o) => ({ id: o.ev.feed || o.ev.repeat ? undefined : o.ev.id, title: o.ev.feed ? 'Busy' : o.ev.title, date: o.date, ...(o.end > o.date ? { to: o.end } : {}), start: hm(o.ev.start), end: hm(o.ev.end), repeats: o.ev.repeat ? true : undefined })), ...(cut ? { note: 'Only the first 200 are listed. Look at a shorter stretch.' } : {}), todos: w.tasks.filter((t) => !t.done && t.date && t.date >= a && t.date <= b).slice(0, 100).map((t) => ({ id: t.id, title: t.title, date: t.date, start: hm(t.at), minutes: t.mins })) }) };
}
const low = (x: string) => x.trim().toLowerCase();
/** Whether this is in the planner right now. Used so pressing Add twice adds once, and so an undo is noticed. */
export function present(m: Made): boolean {
  if (m.kind === 'goal') return getAll('goals').some((g) => !g.done && low(g.title) === low(m.doc.title)); if (m.kind === 'habit') return getAll('habits').some((h) => !h.archived && low(h.name) === low(m.doc.name));
  if (m.kind === 'event') return getAll('events').some((e) => low(e.title) === low(m.doc.title) && e.date === m.doc.date && e.start === m.doc.start); if (m.kind === 'todo') return getAll('tasks').some((t) => low(t.title) === low(m.doc.title) && t.date === m.doc.date);
  if (m.kind === 'month') return getSettings().months?.[m.m] === m.text; return m.kind === 'move_todo' ? getOne('tasks', m.id)?.date === m.date : getOne('events', m.id)?.date === m.date && getOne('events', m.id)?.start === m.start;
}
/** The day it is for went by while the preview was open. */
export const passed = (m: Made): boolean => { const d = m.kind === 'goal' ? m.doc.due : m.kind === 'event' ? m.doc.date : m.kind === 'todo' ? m.doc.date : m.kind === 'move_event' || m.kind === 'move_todo' ? m.date : undefined; return d ? d < today() : m.kind === 'month' && m.m < today().slice(5, 7); };
/** Called from the Add button and from nowhere else. One undoable step. Returns what was really added. */
export function addItems(items: Item[]): string[] {
  const done: string[] = []; const order = ['goal', 'month', 'habit', 'event', 'todo', 'move_event', 'move_todo'];
  act(items.length === 1 ? `Added ${items[0].title}` : `Added ${items.length} things to your planner`, () => {
    for (const { make: m, title } of [...items].sort((a, b) => order.indexOf(a.make.kind) - order.indexOf(b.make.kind))) {
      if (present(m)) { done.push(title); continue; }
      if (m.kind === 'goal') put('goals', m.doc); else if (m.kind === 'habit') put('habits', m.doc); else if (m.kind === 'event') put('events', m.doc);
      else if (m.kind === 'todo') put('tasks', { ...m.doc, goalId: m.goal ? getAll('goals').find((g) => !g.done && low(g.title) === low(m.goal!))?.id : undefined });
      else if (m.kind === 'month') setSettings({ months: { ...getSettings().months, [m.m]: m.text } });
      else if (m.kind === 'move_todo') { if (!getOne('tasks', m.id)) continue; patch('tasks', m.id, { date: m.date }); }
      else { const e = getOne('events', m.id); if (!e || e.feed || e.repeat) continue; patch('events', m.id, { date: m.date, endDate: m.endDate, start: m.start, end: m.end }); }
      done.push(title);
    }
  });
  return done;
}


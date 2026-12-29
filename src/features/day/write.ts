/** Saves the lines that were kept, all as one step that Undo takes back. Called from the Add button and nowhere else. */
import { add, clampDay, diff, phase, today, type ISO } from '@/lib/date';
import { money } from '@/lib/money';
import type { Slot, Tx } from '@/store/schema';
import { areaOf } from '@/store/schema';
import { act, del, getAll, getLog, getOne, getSettings, patch, put, setLog, setSettings, uid } from '@/store/store';
import { applyEdit, removeOcc } from '../calendar/series';
import { mark } from '../habits/actions';
import { logReading } from '../library/reading';
import { addFocus, addSit } from '../mind/data';
import { OUT_CATS, r2, SAVINGS, ym } from '../money/money.logic';
import { guessCat } from '../money/guess';
import { LOGS, SECTION, type DayWorld, type Line, type Make } from './understand';

/** What the planner holds right now, in the shape the reader needs. */
export function dayWorld(day?: ISO): DayWorld {
  const s = getSettings(); const now = today(); const live = phase(); const d = new Date(); const min = live === 'during' ? d.getHours() * 60 + d.getMinutes() : live === 'sample' ? 860 : 0;
  return { today: now, min, h24: s.h24, units: s.units, money: (n) => money(n), events: getAll('events'), tasks: getAll('tasks'), habits: s.off.includes('habits') ? [] : getAll('habits'), books: getAll('books'), pots: getAll('pots'), bills: getAll('bills'), deals: getAll('deals'), usual: { bed: s.targets.bed ?? 1380, wake: s.targets.wake ?? 420 }, ticked: new Set(getAll('checks').filter((c) => c.date === now && c.state !== 'skip').map((c) => c.habitId)), day, early: live === 'before' };
}
/** Why a line cannot be saved yet, if it cannot. */
export function held(l: Line): { why: string; section?: string } | null {
  if (l.kind === 'skip') return null; if ((LOGS.has(l.kind) || l.kind === 'period') && phase() === 'before') return { why: 'Opens on 1 January' };
  if (l.kind === 'period' && !getSettings().cycle?.on) return { why: 'Cycle tracking is off', section: 'cycle' }; const sec = SECTION[l.kind]; return sec && getSettings().off.includes(sec) ? { why: 'This section is hidden', section: sec } : null;
}
/** Shows a hidden section again, because the person asked for something that lives there. */
export const show = (section: string) => { const s = getSettings(); act('Showing it again', () => setSettings(section === 'cycle' ? { cycle: { length: 28, period: 5, ...s.cycle, on: true }, off: s.off.filter((x) => x !== 'body') } : { off: s.off.filter((x) => x !== section) })); };
/** Where a line can be looked at afterwards. */
export function place(m: Make): string[] { const D = 'date' in m && m.date ? [m.date as string] : []; switch (m.k) { case 'event': case 'todo': case 'tick': case 'done': case 'cancel': case 'water': case 'mood': return ['today', ...(m.k === 'cancel' ? [m.on] : D)]; case 'move': return ['today', m.date ?? m.from]; case 'habit': return ['habits']; case 'sleep': return ['body', 'sleep']; case 'steps': case 'weight': case 'workout': case 'sets': return ['body', 'move']; case 'caffeine': case 'meal': return ['body']; case 'period': return ['body', 'cycle']; case 'read': case 'book': return ['library']; case 'pod': return ['library', 'podcasts']; case 'sit': return ['journal', 'sit']; case 'focus': return ['journal', 'focus']; case 'grateful': case 'diary': return ['journal', m.date]; case 'spent': case 'earned': return ['money']; case 'save': return ['money', 'pots']; case 'bill': case 'paid': return ['money', 'bills']; case 'note': return ['notes']; case 'goal': return ['goals']; case 'idea': return ['work', 'content']; case 'client': return ['work', 'clients']; case 'map': return ['maps']; case 'month': return ['calendar', 'year']; default: return ['today']; } }

/** The journal has three lines for good things. A fourth joins the last one rather than being lost. */
export function addGood(now: string[], text: string): string[] { const g = [0, 1, 2].map((i) => now[i] ?? ''); const i = g.findIndex((x) => !x.trim()); if (i >= 0) g[i] = text; else g[2] = `${g[2]}; ${text}`; return g; }
const low = (s: string) => s.trim().toLowerCase();
function one(m: Make) {
  switch (m.k) {
    case 'event': put('events', { title: m.title, date: clampDay(m.date), endDate: m.endDate && clampDay(m.endDate), start: m.start, end: m.end, cat: getOne('cats', m.cat ?? 'me') ? m.cat ?? 'me' : getAll('cats')[0]?.id ?? 'me', repeat: m.repeat }); break;
    case 'todo': put('tasks', { title: m.title, date: m.date, at: m.at, mins: m.mins, pri: m.pri ?? 2, order: Date.now(), ...(m.done ? { done: 1 as const, doneAt: Date.now() } : {}) }); break;
    case 'habit': if (!getAll('habits').some((h) => !h.archived && low(h.name) === low(m.name))) put('habits', { name: m.name, days: m.days, ...(m.per ? { per: m.per } : {}), area: m.area, slot: areaOf(m.area).slot, order: Date.now(), since: today() }); break;
    case 'tick': mark(m.id, m.date, m.skip ? 'skip' : 'done'); break; case 'done': patch('tasks', m.id, { done: 1, doneAt: Date.now() }); break;
    case 'move': { if (m.col === 'tasks') { patch('tasks', m.id, { ...(m.date ? { date: m.date } : {}), ...(m.start === undefined ? {} : { at: m.start }) }); break; } const e = getOne('events', m.id); if (!e) break; const start = m.start ?? e.start; const len = e.start !== undefined && e.end !== undefined ? e.end - e.start : 60; const { id: _i, u: _u, ...base } = e; const by = diff(m.date ?? m.from, m.from); const from = e.repeat ? m.from : e.date; const span = e.endDate ? add(from, by + diff(e.endDate, e.date)) : undefined; const next = { ...base, date: clampDay(add(from, by)), endDate: span && clampDay(span), start, end: start === undefined ? undefined : Math.min(1440, start + len) }; for (const d of applyEdit(e, m.from, next, e.repeat ? 'one' : 'every', uid())) put('events', d); break; }
    case 'cancel': { if (m.col === 'tasks') { del('tasks', m.id); break; } const e = getOne('events', m.id); if (!e) break; const r = removeOcc(e, m.on, m.all ? 'every' : 'one'); 'remove' in r ? del('events', r.remove) : put('events', r.save); break; }
    case 'rename': m.col === 'habits' ? patch('habits', m.id, { name: m.to }) : patch(m.col, m.id, { title: m.to }); break;
    case 'water': setLog(m.date, 'water', { ml: (getLog(m.date, 'water')?.ml ?? 0) + m.ml }); break; case 'sleep': setLog(m.date, 'sleep', { bed: m.bed, wake: m.wake, ...(m.quality ? { quality: m.quality } : {}) }); break;
    case 'mood': { const cur = getLog(m.date, 'mood'); setLog(m.date, 'mood', { ...(m.mood ? { mood: m.mood } : {}), ...(m.energy ? { energy: m.energy } : {}), ...(m.tags.length ? { tags: [...new Set([...(cur?.tags ?? []), ...m.tags])] } : {}) }); break; }
    case 'steps': setLog(m.date, 'steps', { n: m.add ? (getLog(m.date, 'steps')?.n ?? 0) + m.n : m.n }); break; case 'weight': setLog(m.date, 'weight', { kg: m.kg }); break;
    case 'read': { logReading(m.date, m.mins, m.pages, m.bookId); const b = m.bookId ? getOne('books', m.bookId) : undefined; if (b && m.pages) { const page = (b.page ?? 0) + m.pages; patch('books', b.id, { page: b.pages ? Math.min(b.pages, page) : page, ...(b.status === 'want' ? { status: 'reading' as const } : {}) }); } break; }
    case 'sit': addSit(m.date, m.mins, 'quiet'); break; case 'focus': addFocus(m.date, m.mins); break; case 'caffeine': setLog(m.date, 'caffeine', { cups: (getLog(m.date, 'caffeine')?.cups ?? 0) + m.cups }); break;
    case 'meal': put('meals', { date: m.date, slot: m.slot, name: m.name, at: Date.now() }); break; case 'workout': put('workouts', { date: m.date, name: m.name, mins: m.mins, kind: m.kind }); break;
    case 'sets': { const w = getAll('workouts').find((x) => x.date === m.date && x.sets?.length); const sets = [...(w?.sets ?? []), ...m.sets]; const mins = Math.max(w?.mins ?? 0, Math.min(120, Math.max(10, sets.length * 3))); w ? patch('workouts', w.id, { sets, mins }) : put('workouts', { date: m.date, name: 'Weights', mins, kind: 'strength', sets }); break; }
    case 'spent': { const cat = guessCat(m.note); put('tx', { date: m.date, amount: r2(m.amount), dir: 'out', cat: OUT_CATS.includes(cat) ? cat : 'Other', note: m.note }); break; } case 'earned': put('tx', { date: m.date, amount: r2(m.amount), dir: 'in', cat: /salary|pay\b|wage/i.test(m.note) ? 'Salary' : /client|order|invoice|project|freelance|job/i.test(m.note) ? 'Client' : /gift/i.test(m.note) ? 'Gift' : 'Other', note: m.note }); break;
    case 'save': { const id = m.pot ?? put('pots', { name: m.name, target: m.amount, saved: 0, slot: 3 as Slot }); const p = getOne('pots', id); if (!p) break; patch('pots', id, { saved: r2(p.saved + m.amount) }); put('tx', { id: `pot:${id}:${uid()}`, date: m.date, amount: r2(m.amount), dir: 'out', cat: SAVINGS, note: p.name } as Tx); break; }
    case 'bill': m.id ? patch('bills', m.id, { amount: r2(m.amount), day: m.day }) : put('bills', { name: m.name, amount: r2(m.amount), day: m.day, every: 'month', from: `${ym(today())}-01`, cat: guessCat(m.name) === 'Other' ? 'Home' : guessCat(m.name) }); break;
    case 'paid': { const b = getOne('bills', m.id); if (!b) break; patch('bills', b.id, { paid: { ...b.paid, [ym(m.date)]: 1 } }); put('tx', { id: `bill:${b.id}:${ym(m.date)}`, date: m.date, amount: r2(m.amount), dir: 'out', cat: b.cat, note: b.name } as Tx); break; }
    case 'note': put('notes', { title: m.text.slice(0, 80), body: m.text, made: Date.now() }); break; case 'grateful': setLog(m.date, 'journal', { good: addGood(getLog(m.date, 'journal')?.good ?? [], m.text) }); break;
    case 'diary': { const free = getLog(m.date, 'journal')?.free?.trim(); setLog(m.date, 'journal', { free: free ? `${free}\n${m.text}` : m.text }); break; }
    case 'goal': put('goals', { title: m.title, area: m.area, year: Number(m.due.slice(0, 4)), since: today(), due: m.due, steps: [], order: Date.now() }); break;
    case 'book': m.id ? patch('books', m.id, { status: m.status, ...(m.status === 'done' ? { finished: today() } : {}) }) : put('books', { title: m.title, status: m.status, ...(m.status === 'done' ? { finished: today() } : {}) }); break;
    case 'pod': put('pods', { title: m.title, status: m.done ? 'done' : 'queue', ...(m.done ? { date: today() } : {}) }); break; case 'idea': put('content', { title: m.title, channel: '', stage: 'idea' }); break; case 'client': put('deals', { name: m.name, stage: 'lead', note: m.note }); break;
    case 'period': if (!getAll('cycles').some((c) => c.start === m.date)) put('cycles', { start: m.date }); break; case 'map': put('maps', { title: m.title, layout: 'radial', order: Date.now(), root: { id: uid(), text: m.title, kids: [] } }); break; case 'month': setSettings({ months: { ...getSettings().months, [m.m]: m.text } }); break;
  }
}
export function write(lines: Line[], also: (l: Line) => Line['also']) {
  const go = lines.filter((l) => l.kind !== 'skip' && !held(l)); if (!go.length) return 0;
  act(go.length === 1 ? `${go[0].tag}: ${go[0].title}` : `Saved ${go.length} things`, () => { for (const l of go) { one(l.make); for (const a of also(l)) a.k === 'tick' ? mark(a.id, a.date, 'done') : patch('tasks', a.id, { done: 1, doneAt: Date.now() }); } }); return go.length;
}

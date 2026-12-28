/**
 * Setup: turns a few answers into a planner that is ready to use. Pure rules, no AI.
 * Every item says why it is there, and the person can untick any of it before it is applied.
 */
import { YEAR } from '@/brand';
import { dueOf, add, clampDay, clock, dow, duration, LAST, short, type ISO } from '@/lib/date';
import { habitDays } from '@/lib/habitdays';
import { entryInYear } from '@/lib/parse';
import { AREAS, areaOf, type Area, type Event, type Settings, type Slot, type Targets } from '@/store/schema';

export interface GoalTemplate { area: Area; title: string; hours: number; steps: string[]; habit: string; suits: string[] }
export type Before = 'first' | 'toomuch' | 'forgot' | 'guilt' | 'life';
export interface Answers {
  name: string; title: string; areas: Area[]; scores: Partial<Record<Area, number>>;
  /** one per chosen area; steps and habit are empty when they wrote their own */
  goals: Partial<Record<Area, { title: string; steps: string[]; habit: string; hours: number }>>;
  wake: number; bed: number; job: 'job' | 'own' | 'creator' | 'study' | 'home'; days: number[]; from: number; to: number;
  hours: number; best: 'morning' | 'midday' | 'evening'; track: string[];
  weight?: number; active: 'little' | 'some' | 'lots'; income?: number; saveFor: string; saveAmount?: number; saveBy?: ISO;
  dates: string[]; before: Before; theme: string; mode: Settings['mode'];
}
export const blankAnswers = (): Answers => ({ name: '', title: '', areas: [], scores: {}, goals: {}, wake: 420, bed: 1380, job: 'job', days: [1, 2, 3, 4, 5], from: 570, to: 1110, hours: 5, best: 'evening', track: ['habits', 'goals', 'water', 'sleep', 'mood', 'notes'], active: 'some', saveFor: '', dates: [], before: 'first', theme: 'ember', mode: 'dark' });

export type Made =
  | { kind: 'target'; set: Partial<Targets> } | { kind: 'habit'; name: string; tiny?: string; days: number[]; per?: number; area: Area; slot: Slot }
  | { kind: 'goal'; title: string; area: Area; steps: string[]; due: ISO } | { kind: 'event'; ev: Omit<Event, 'id' | 'u'> } | { kind: 'task'; title: string; date: ISO; pri: 1 | 2 | 3; goal?: string }
  | { kind: 'budget'; cat: string; limit: number } | { kind: 'pot'; name: string; target: number; due?: ISO } | { kind: 'map' };
export interface Item { id: string; group: 'Goals' | 'Habits' | 'Calendar' | 'Daily targets' | 'Money' | 'First steps'; title: string; why: string; make: Made }
export interface Result { settings: Partial<Settings>; items: Item[]; scores?: Record<Area, number>; notes: string[] }

/** What each thing they can track switches on: cards on Today, and sections in the menu. */
export const TRACK: { id: string; name: string; blocks: string[]; nav: string[]; areas: Area[] }[] = [
  { id: 'habits', name: 'Habits', blocks: ['habits'], nav: ['habits'], areas: [...AREAS.map((a) => a.id)] }, { id: 'goals', name: 'Goals', blocks: [], nav: ['goals', 'plans'], areas: [...AREAS.map((a) => a.id)] },
  { id: 'water', name: 'Water', blocks: ['water'], nav: ['body'], areas: ['body'] }, { id: 'sleep', name: 'Sleep', blocks: ['sleep'], nav: ['body'], areas: ['body', 'mind'] }, { id: 'move', name: 'Movement', blocks: ['move'], nav: ['body'], areas: ['body'] }, { id: 'food', name: 'Food', blocks: ['food'], nav: ['body'], areas: [] },
  { id: 'mood', name: 'Mood', blocks: ['mood'], nav: ['patterns'], areas: ['mind', 'love'] }, { id: 'notes', name: 'Journal and notes', blocks: ['notes'], nav: ['journal', 'notes'], areas: ['mind', 'growth'] }, { id: 'sit', name: 'Meditation', blocks: ['sit'], nav: ['journal'], areas: ['mind'] }, { id: 'read', name: 'Books and podcasts', blocks: ['read'], nav: ['library'], areas: ['growth', 'fun'] },
  { id: 'money', name: 'Money', blocks: ['money'], nav: ['money'], areas: ['money'] }, { id: 'work', name: 'Business and content', blocks: [], nav: ['work'], areas: [] }, { id: 'maps', name: 'Mind maps', blocks: [], nav: ['maps'], areas: ['growth', 'work'] }, { id: 'cycle', name: 'Cycle', blocks: ['cycle'], nav: ['body'], areas: [] },
];
/** Suggested trackers for what they said matters, before they change anything. */
export function suggestTrack(areas: Area[], job: Answers['job']): string[] {
  const s = new Set(['habits', 'goals', 'notes']); for (const t of TRACK) if (t.areas.some((a) => areas.includes(a) && t.areas.length < 5)) s.add(t.id); if (job === 'own' || job === 'creator') s.add('work'); if (!areas.length) ['water', 'sleep', 'mood'].forEach((x) => s.add(x)); return TRACK.filter((t) => s.has(t.id)).map((t) => t.id);
}
/** Goal ideas for one area, best first: fits the hours, and gentler ones when that area scores low. */
export function suggestGoals(all: GoalTemplate[], area: Area, hours: number, score?: number): GoalTemplate[] {
  const rank = (t: GoalTemplate) => (t.hours <= 1 && hours > 1 ? -12 : 0) + (t.hours <= hours ? 20 : -10 * (t.hours - hours)) + (score !== undefined && score <= 4 ? (t.suits.includes('beginner') || t.suits.includes('restart') ? 12 : 0) : t.suits.includes('ambitious') ? 6 : 0) + (hours <= 3 && t.suits.includes('busy') ? 8 : 0);
  return all.filter((t) => t.area === area).map((t, i) => ({ t, r: rank(t) - i * 0.01 })).sort((a, b) => b.r - a.r).slice(0, 5).map((x) => x.t);
}
const HABIT_CAP: Record<Before, number> = { first: 3, toomuch: 2, forgot: 3, guilt: 2, life: 3 };
const span = (from: number, to: number) => (to - from + 1440) % 1440;

export function buildSetup(a: Answers, today: ISO, money: (n: number) => string, h24 = false): Result {
  const y = YEAR; const items: Item[] = []; const notes: string[] = []; const t = (m: number) => clock(m, h24); const has = (x: string) => a.track.includes(x); const start = clampDay(today);
  const push = (group: Item['group'], title: string, why: string, mk: Made) => items.push({ id: `${group}:${title}`, group, title, why, make: mk });
  const next = (days: number[]) => { for (let i = 0; i < 7; i++) if (days.includes(dow(add(start, i)))) return add(start, i); return start; };
  const works = a.job !== 'home' && a.days.length > 0; const freeDays = [0, 1, 2, 3, 4, 5, 6].filter((d) => !works || !a.days.includes(d));

  // Goals, each with a small habit and real time in the week.
  const chosen = a.areas.filter((x) => a.goals[x]?.title.trim()); const cap = HABIT_CAP[a.before]; let habits = 0; const each = chosen.length ? a.hours / chosen.length : 0; const spots = [[2, 4], [1, 3], [6, 0]];
  chosen.forEach((area, i) => {
    const g = a.goals[area]!; const title = g.title.trim(); const due = dueOf(title, start); push('Goals', title, `You said ${areaOf(area).name.toLowerCase()} matters this year${g.steps.length ? `. ${g.steps.length} steps are ready to tick` : '. Add the steps when you know them'}.`, { kind: 'goal', title, area, steps: g.steps, due });
    if (g.steps[0]) push('First steps', g.steps[0], `The first step of “${title}”.`, { kind: 'task', title: g.steps[0], date: start, pri: 1, goal: title });
    if (has('habits') && g.habit && habits < cap) { habits++; push('Habits', g.habit, `Small enough for a bad day, and it feeds “${title}”.`, { kind: 'habit', name: g.habit, ...habitDays(g.habit), area, slot: areaOf(area).slot }); }
    const daily = /\b(daily|every day|each day|every night)\b/i.test(title); const want = Math.min(each, g.hours || each);
    if (want >= 0.75 && !daily) {
      const days = spots[i % 3]; const at = (d: number) => { const busy = works && a.days.includes(d); const at0 = a.best === 'morning' ? a.wake + 30 : a.best === 'midday' ? (busy ? Math.max(a.from, Math.min(a.to - 60, 780)) : 720) : busy ? Math.max(a.to + 45, 1080) : 1050; return Math.min(1320, Math.round(at0 / 15) * 15); };
      const mins = Math.min(120, Math.max(20, Math.round((want * 60) / days.length / 5) * 5)); const same = at(days[0]) === at(days[1]); const nice = (d: number) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]; const cat = area === 'work' || area === 'money' ? 'work' : area === 'body' ? 'health' : area === 'family' || area === 'love' ? 'family' : 'me';
      for (const set of same ? [days] : days.map((d) => [d])) { const s = at(set[0]); push('Calendar', `${title}: ${set.map(nice).join(' and ')} at ${t(s)}`, `${duration(mins)} each, from the ${a.hours} hours a week you have, in the ${a.best === 'midday' ? 'middle of the day' : a.best} you said suits you.`, { kind: 'event', ev: { title, date: next(set), start: s, end: Math.min(1439, s + mins), cat, repeat: { freq: 'week', every: 1, days: set, ...(due < LAST ? { until: due } : {}) } } }); }
    }
  });
  if (chosen.length && has('maps')) push('Goals', `A mind map of ${y}`, 'Your areas, goals and steps, already laid out.', { kind: 'map' });

  // Targets, each with its sum.
  const asleep = span(a.bed, a.wake) / 60; const sleep = Math.round(Math.min(9, Math.max(6, asleep - 0.25)) * 4) / 4;
  if (has('sleep')) push('Daily targets', `${sleep} hours of sleep`, `${t(a.bed)} to ${t(a.wake)} is ${duration(span(a.bed, a.wake))}, less 15 minutes to drop off${asleep < 6.25 ? '. That is short, so aim to move bedtime earlier' : ''}.`, { kind: 'target', set: { sleep, bed: a.bed, wake: a.wake } });
  if (has('water')) { const kg = a.weight; const extra = a.active === 'lots' ? 400 : a.active === 'some' ? 200 : 0; const said = chosen.some((x) => /\b(two|2) lit(re|er)s\b.*\bwater\b|\bwater\b.*\b(two|2) lit(re|er)s\b/i.test(a.goals[x]!.title)); const ml = said ? 2000 : kg ? Math.round((Math.min(kg, 100) * 30 + extra) / 50) * 50 : 2000 + extra; push('Daily targets', `${(ml / 1000).toFixed(ml % 1000 && ml % 100 ? 2 : 1)} litres of water`, said ? 'The amount in your goal.' : kg ? `${Math.min(kg, 100)} kg × 30 ml${extra ? ` + ${extra} ml for moving` : ''}. With a heart or kidney condition, use your doctor’s number instead.` : `A usual starting point${extra ? ` of 2 litres, plus ${extra} ml for moving` : ''}. Add your weight later for a closer one.`, { kind: 'target', set: { water: ml } }); }
  if (has('move')) { const [steps, w] = { little: [5000, 2], some: [7500, 3], lots: [10000, 4] }[a.active]; push('Daily targets', `${steps.toLocaleString()} steps, ${w} workouts a week`, `A small stretch from moving ${a.active === 'little' ? 'very little' : a.active === 'some' ? 'some days' : 'most days'}.`, { kind: 'target', set: { steps, workouts: w } }); }
  if (has('read')) push('Daily targets', '15 minutes of reading', 'At 30 pages an hour that is about ten books in a year.', { kind: 'target', set: { read: 15 } });
  if (has('sit')) push('Daily targets', '5 minutes of sitting', 'Short enough to do before you talk yourself out of it.', { kind: 'target', set: { sit: 5 } });

  // Money.
  if (has('money')) {
    if (a.income) for (const [cat, share] of [['Food', 0.12], ['Eating out', 0.06], ['Fun', 0.05], ['Shopping', 0.06]] as const) push('Money', `${cat}: up to ${money(Math.round((a.income * share) / 100) * 100)} a month`, `${Math.round(share * 100)}% of ${money(a.income)}. A starting guess to correct after one month.`, { kind: 'budget', cat, limit: Math.round((a.income * share) / 100) * 100 });
    if (a.saveFor.trim() && a.saveAmount) { const months = a.saveBy ? Math.max(1, Math.round((Date.parse(a.saveBy) - Date.parse(today)) / 2_629_800_000)) : undefined; push('Money', `Save for ${a.saveFor.trim()}`, months ? `${money(a.saveAmount)} ÷ ${months} months is ${money(Math.ceil(a.saveAmount / months))} a month${a.income ? `, ${Math.round((a.saveAmount / months / a.income) * 100)}% of what comes in` : ''}.` : `${money(a.saveAmount)} in total. Add a date to see the monthly amount.`, { kind: 'pot', name: a.saveFor.trim(), target: a.saveAmount, due: a.saveBy }); }
  }
  // Dates they typed in their own words.
  for (const raw of a.dates.map((x) => x.trim()).filter(Boolean)) {
    const line = raw.charAt(0).toUpperCase() + raw.slice(1);
    const p = entryInYear(line, { today, min: 0 }); if (!p.title || !p.date || p.outside) { notes.push(`“${line}” had no ${YEAR} date I could read, so it is on your list.`); push('First steps', line, 'No date yet.', { kind: 'task', title: line, date: start, pri: 2 }); continue; }
    const birthday = /birthday|anniversary/i.test(p.title); const end = p.start === undefined ? undefined : p.end ?? Math.min(1439, p.start + 60);
    push('Calendar', p.title, p.bits.join(', ') + (birthday && !p.repeat ? ', every year' : ''), { kind: 'event', ev: { title: p.title, date: p.date, ...(p.endDate ? { endDate: p.endDate } : {}), ...(p.start !== undefined ? { start: p.start, end } : {}), cat: p.catHint ?? (birthday ? 'family' : 'me'), ...(p.repeat ? { repeat: p.repeat } : birthday ? { repeat: { freq: 'year', every: 1 } } : {}) } });
  }
  // What went wrong last time changes the shape of the planner itself.
  const blocks = ['plan', 'tasks', 'ahead', ...TRACK.filter((x) => a.track.includes(x.id)).flatMap((x) => x.blocks)]; let today_ = blocks;
  if (a.before === 'toomuch' && blocks.length > 5) { today_ = blocks.slice(0, 5); notes.push('Too much to fill in last time, so Today starts with five cards. The rest wait under Arrange this page.'); }
  if (a.before === 'forgot') { const at = Math.min(1420, Math.round((a.wake + 30) / 5) * 5); push('Calendar', `Open the planner, every day at ${t(at)}`, 'You said you forgot about the last one. Export your calendar to your phone and it will remind you.', { kind: 'event', ev: { title: 'Open the planner', date: start, start: at, end: at + 10, cat: 'me', repeat: { freq: 'day', every: 1 } } }); }
  if (a.before === 'guilt') notes.push('No streaks here. Habits show “5 of the last 7 days” and a missed day never resets anything.');
  if (a.before === 'life') notes.push('Life got in the way last time. On a hard day, “Make today lighter” keeps one thing and moves the rest.');
  // The review waits until any goal session that evening is over.
  let rev = 1080; for (const x of items) if (x.make.kind === 'event' && x.make.ev.repeat?.freq === 'week' && x.make.ev.repeat.days?.includes(0) && x.make.ev.start! < rev + 15 && x.make.ev.end! > rev) rev = Math.min(1380, Math.ceil((x.make.ev.end! + 10) / 15) * 15);
  if (chosen.length) push('Calendar', `Weekly review, Sun at ${t(rev)}`, 'Fifteen minutes: what moved, what is stuck, what is next.', { kind: 'event', ev: { title: 'Weekly review', date: next([0]), start: rev, end: rev + 15, cat: 'me', repeat: { freq: 'week', every: 1, days: [0] } } });
  if (chosen.length) for (const [d, q] of [['03-31', 'First'], ['06-30', 'Second'], ['09-30', 'Third'], ['12-31', 'Fourth']] as const) { const date = `${YEAR}-${d}`; if (date >= start) push('Calendar', `${q} quarter review, ${short(date)}`, 'Look at each goal against the time gone, and change what is not working.', { kind: 'event', ev: { title: `${q} quarter review`, date, cat: 'me' } }); }
  if (works && has('habits') && habits < cap) push('Habits', 'Write down tomorrow’s one thing', `At ${t(a.to)}, before you stop work.`, { kind: 'habit', name: 'Write down tomorrow’s one thing', tiny: 'Three words', days: a.days, area: 'work', slot: 4 });

  const nav = new Set(TRACK.filter((x) => a.track.includes(x.id)).flatMap((x) => x.nav)); if (works && a.hours > 0 && freeDays.length === 0) notes.push('You work every day of the week, so goal time sits around your hours.');
  const scored = AREAS.filter((x) => a.scores[x.id] !== undefined);
  return {
    settings: { name: a.name.trim(), title: a.title.trim() || undefined, theme: a.theme, mode: a.mode, today: today_, off: [...new Set(TRACK.flatMap((x) => x.nav))].filter((n) => !nav.has(n)), focusArea: a.areas[0], income: a.income || undefined, ...(has('cycle') ? { cycle: { on: true, length: 28, period: 5 } } : {}) },
    items: items.filter((x) => x.make.kind !== 'event' || x.make.ev.date <= LAST), notes, ...(scored.length >= 4 ? { scores: Object.fromEntries(AREAS.map((x) => [x.id, a.scores[x.id] ?? 5])) as Record<Area, number> } : {}),
  };
}

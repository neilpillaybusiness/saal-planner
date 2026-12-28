import { add, LAST, short, type ISO } from '@/lib/date';
import type { Area } from '@/store/schema';

export interface ShelfBook { t: string; a: string; topic: string; p: number; level: 'easy' | 'medium' | 'deep'; why: string }
export interface Show { show: string; host: string; topic: string; mins: number; why: string }

export const TOPICS = ['habits', 'mind', 'sleep', 'fitness', 'food', 'money', 'business', 'content', 'people', 'science', 'ideas', 'india', 'biography', 'fiction'];
export const topicName = (t: string) => ({ india: 'India', mind: 'Calm and mind' } as Record<string, string>)[t] ?? t.charAt(0).toUpperCase() + t.slice(1);
export const topicSlot = (t: string | undefined) => (({ habits: 3, mind: 6, sleep: 4, fitness: 1, food: 8, money: 2, business: 4, content: 7, people: 7, science: 5, ideas: 6, india: 8, biography: 5, fiction: 1 } as const)[t ?? ''] ?? 2);

export const HELP: { id: string; label: string; topics: string[] }[] = [
  { id: 'habits', label: 'Better habits', topics: ['habits'] }, { id: 'calm', label: 'A calmer head', topics: ['mind'] }, { id: 'rest', label: 'Sleep', topics: ['sleep'] },
  { id: 'body', label: 'Health and food', topics: ['fitness', 'food'] }, { id: 'money', label: 'Money', topics: ['money'] }, { id: 'work', label: 'Work and business', topics: ['business', 'content'] },
  { id: 'people', label: 'People', topics: ['people'] }, { id: 'world', label: 'How the world works', topics: ['science', 'ideas', 'india'] }, { id: 'story', label: 'A good story', topics: ['fiction', 'biography'] },
];
const AREA_TOPICS: Record<Area, string[]> = { body: ['fitness', 'food', 'sleep'], mind: ['mind'], work: ['business'], money: ['money'], love: ['people'], family: ['people'], fun: ['fiction'], growth: ['habits', 'ideas'] };
const AREA_NAMES: Record<Area, string> = { body: 'Body', mind: 'Mind', work: 'Work', money: 'Money', love: 'Love', family: 'Family', fun: 'Fun', growth: 'Growth' };

/** The two weakest areas, and only if they sit below your own average. Works on any scale. */
export function lowAreas(scores: Partial<Record<Area, number>> | undefined): Area[] {
  const e = Object.entries(scores ?? {}) as [Area, number][]; if (!e.length) return [];
  const avg = e.reduce((s, [, n]) => s + n, 0) / e.length;
  return e.filter(([, n]) => n < avg).sort((a, b) => a[1] - b[1]).slice(0, 2).map(([a]) => a);
}

/** Days of reading left. Today counts as the first day. */
export const daysLeft = (pages: number, page: number, perDay: number) => Math.ceil(Math.max(0, pages - page) / perDay);
export const finishDate = (pages: number, page: number, perDay: number, from: ISO): ISO | null => (perDay > 0 && pages > page ? add(from, daysLeft(pages, page, perDay) - 1) : null);
/** "on Wed 18 Aug". The planner never prints a date past its year. */
export const finishOn = (d: ISO) => (d > LAST ? 'after this year ends' : `on ${short(d)}`);
export const PACE: Record<ShelfBook['level'], number> = { easy: 0.8, medium: 0.65, deep: 0.5 };
export const pagesPerDay = (mins: number, level: ShelfBook['level']) => Math.max(1, Math.round(mins * PACE[level]));
/** Average pages a day over the days you logged pages, else null. */
export function usualPages(days: { pages?: number }[]): number | null {
  const p = days.map((d) => d.pages ?? 0).filter((n) => n > 0); return p.length ? Math.round(p.reduce((a, b) => a + b, 0) / p.length) : null;
}

export interface Ask { help: string; mins: number; level: ShelfBook['level']; kind: 'either' | 'fiction' | 'nonfiction' }
export interface Pick { book: ShelfBook; score: number; reason: string; perDay: number; finish: ISO; sum: string }
const norm = (s: string) => s.toLowerCase().replace(/^(the|a|an) /, '').replace(/[^a-z0-9]/g, '');
const RANK = { easy: 0, medium: 1, deep: 2 };

export function pickBooks(books: ShelfBook[], ask: Ask, low: Area[], owned: string[], skipped: string[], today: ISO, n = 3): Pick[] {
  const have = new Set(owned.map(norm)); const no = new Set(skipped);
  const help = HELP.find((h) => h.id === ask.help) ?? HELP[0];
  const scored = books.filter((b) => !have.has(norm(b.t)) && !no.has(b.t) && (ask.kind === 'either' || (ask.kind === 'fiction') === (b.topic === 'fiction'))).map((book): Pick => {
    const why: string[] = []; let score = 0;
    if (help.topics.includes(book.topic)) { score += 8; why.push(`It is about ${topicName(book.topic).toLowerCase()}, which you asked for.`); }
    const gap = Math.abs(RANK[book.level] - RANK[ask.level]);
    score += gap === 0 ? 3 : gap === 1 ? 1 : -2;
    if (gap === 0) why.push(`${book.level === 'easy' ? 'An easy' : book.level === 'medium' ? 'A medium' : 'A deep'} read, as you wanted.`);
    const area = low.find((a) => AREA_TOPICS[a].includes(book.topic));
    if (area) { score += 3; why.push(`${AREA_NAMES[area]} is low on your life wheel.`); }
    const perDay = pagesPerDay(ask.mins, book.level); const days = daysLeft(book.p, 0, perDay);
    score += days <= 21 ? 2 : days <= 45 ? 1 : 0;
    const finish = add(today, days - 1);
    return { book, score, reason: why.join(' '), perDay, finish, sum: `${book.p} pages at about ${perDay} a day is ${days} days, so you finish ${finishOn(finish)}.` };
  }).sort((a, b) => b.score - a.score || a.book.p - b.book.p || a.book.t.localeCompare(b.book.t));
  const out: Pick[] = []; const authors = new Set<string>();
  for (const p of scored) { if (authors.has(p.book.a)) continue; authors.add(p.book.a); out.push(p); if (out.length === n) break; }
  return out;
}

/** Shows that fit the time you have come first, longest fit first; then the closest over. */
export function pickShows(shows: Show[], topic: string, mins: number, have: string[] = [], n = 4): Show[] {
  const mine = new Set(have.map(norm));
  const cost = (s: Show) => (s.mins <= mins ? mins - s.mins : 1000 + s.mins - mins);
  return shows.filter((s) => (!topic || s.topic === topic) && !mine.has(norm(s.show))).sort((a, b) => cost(a) - cost(b) || a.show.localeCompare(b.show)).slice(0, n);
}
export function safeUrl(u: string | undefined): string | null {
  if (!u) return null;
  try { const url = new URL(u.trim()); return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null; } catch { return null; }
}

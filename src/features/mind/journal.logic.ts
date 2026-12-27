import { add, addMonths, type ISO } from '@/lib/date';
import type { LogKinds } from '@/store/schema';

export type Entry = LogKinds['journal'];
export type Tone = 'low' | 'any' | 'good';
export interface EveningQ { q: string; for: Tone }

export const toneFor = (mood: number | undefined): Tone => (!mood || mood === 3 ? 'any' : mood < 3 ? 'low' : 'good');

/** Small seeded generator so a date always gets the same questions. */
function rng(seed: string) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
export function shuffle<T>(list: T[], seed: string): T[] {
  const r = rng(seed); const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/** Questions answered in the 14 days before `date`. */
export function recentlyAnswered(entries: Map<ISO, Entry>, date: ISO, days = 14): Set<string> {
  const out = new Set<string>();
  for (let i = 1; i <= days; i++) {
    const e = entries.get(add(date, -i)); if (!e) continue;
    for (const part of [e.morning, e.evening]) for (const [q, a] of Object.entries(part ?? {})) if (a.trim()) out.add(q);
  }
  return out;
}

/**
 * n questions for a date. `tiers` are tried in order (the mood's own pool first, then spares).
 * `answered` today's questions stay on the page. Each entry in `swapped` is replaced in place.
 */
export function choose(tiers: string[][], date: ISO, salt: string, n: number, recent: Set<string>, answered: string[] = [], swapped: string[] = []): string[] {
  const order = [...new Set(tiers.flatMap((pool, i) => shuffle(pool, `${date}:${salt}:${i}`)))].filter((q) => !recent.has(q));
  const slots = [...answered];
  for (const q of order) { if (slots.length >= n) break; if (!slots.includes(q)) slots.push(q); }
  const used = new Set<string>();
  for (const s of swapped) {
    used.add(s);
    const i = slots.indexOf(s); if (i < 0 || answered.includes(s)) continue;
    const next = order.find((q) => !slots.includes(q) && !used.has(q)) ?? order.find((q) => !slots.includes(q) && q !== s);
    if (next) slots[i] = next;
  }
  return slots;
}
export const answeredIn = (part: Record<string, string> | undefined) => Object.entries(part ?? {}).filter(([, a]) => a.trim()).map(([q]) => q);
export const eveningTiers = (pool: EveningQ[], tone: Tone): string[][] => {
  const of = (t: Tone) => pool.filter((p) => p.for === t).map((p) => p.q);
  return tone === 'any' ? [of('any'), [...of('low'), ...of('good')]] : [of(tone), of('any')];
};

export const hasWriting = (e: Entry | undefined): boolean =>
  !!e && (!!e.free?.trim() || !!e.good?.some((g) => g.trim()) || answeredIn(e.morning).length > 0 || answeredIn(e.evening).length > 0);

/** What was written, without questions or headings. */
export const preview = (e: Entry): string =>
  [...Object.values(e.morning ?? {}), ...Object.values(e.evening ?? {}), ...(e.good ?? []), e.free ?? ''].filter((x) => x.trim()).join(' · ').replace(/\s+/g, ' ');

/** Plain text of one day, without the date line. */
export function entryText(e: Entry): string {
  const out: string[] = [];
  const qa = (title: string, part?: Record<string, string>) => { const q = answeredIn(part); if (q.length) out.push(title, ...q.map((k) => `${k}\n${part![k].trim()}\n`)); };
  qa('Morning', e.morning); qa('Evening', e.evening);
  const good = (e.good ?? []).filter((g) => g.trim()); if (good.length) out.push('Three good things', ...good.map((g) => `- ${g.trim()}`), '');
  if (e.free?.trim()) out.push('Notes', e.free.trim(), '');
  return out.join('\n').trim();
}
export function exportText(entries: Map<ISO, Entry>, label: (d: ISO) => string): string {
  return [...entries].filter(([, e]) => hasWriting(e)).sort(([a], [b]) => a.localeCompare(b)).map(([d, e]) => `${label(d)}\n${'='.repeat(label(d).length)}\n\n${entryText(e)}\n`).join('\n\n');
}

export interface Hit { date: ISO; snippet: string }
export function search(entries: Map<ISO, Entry>, query: string, limit = 30): Hit[] {
  const q = query.trim().toLowerCase(); if (q.length < 2) return [];
  const hits: Hit[] = [];
  for (const [date, e] of [...entries].sort(([a], [b]) => b.localeCompare(a))) {
    const text = preview(e);
    const i = text.toLowerCase().indexOf(q); if (i < 0) continue;
    const from = Math.max(0, i - 40);
    hits.push({ date, snippet: `${from ? '…' : ''}${text.slice(from, i + q.length + 60)}${i + q.length + 60 < text.length ? '…' : ''}` });
    if (hits.length >= limit) break;
  }
  return hits;
}
export function onThisDay(entries: Map<ISO, Entry>, date: ISO) {
  return ([['A month ago', -1], ['Six months ago', -6], ['A year ago', -12]] as const)
    .map(([label, n]) => ({ label, date: addMonths(date, n) })).filter((x) => hasWriting(entries.get(x.date)));
}

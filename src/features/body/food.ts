import type { Meal } from '@/store/schema';

export type Diet = 'vegan' | 'veg' | 'egg' | 'nonveg';
export interface Idea { n: string; slot: Meal['slot']; kcal: number; p: number; diet: Diet; mins: number; what: string }
export interface Food { n: string; serving: string; kcal: number; p: number; c: number; f: number; cat: string; diet: Diet }
export interface Suggestion { name: string; kcal?: number; p?: number; from: 'yours' | 'saved' | 'ideas' | 'foods'; hint?: string }

export const SLOTS: { v: Meal['slot']; label: string }[] = [{ v: 'breakfast', label: 'Breakfast' }, { v: 'lunch', label: 'Lunch' }, { v: 'dinner', label: 'Dinner' }, { v: 'snack', label: 'Snack' }];
export const slotAt = (hour: number): Meal['slot'] => (hour < 11 ? 'breakfast' : hour < 16 ? 'lunch' : hour < 18 ? 'snack' : 'dinner');

/** What someone on this diet can eat: vegetarians eat vegan food, egg eaters also eat vegetarian food, and so on. */
const RANK: Record<Diet, number> = { vegan: 0, veg: 1, egg: 2, nonveg: 3 };
export const suits = (food: Diet, eater: Diet) => RANK[food] <= RANK[eater];

export const pool = (ideas: Idea[], f: { slot: Meal['slot']; diet: Diet; mins: number }) => ideas.filter((i) => i.slot === f.slot && suits(i.diet, f.diet) && i.mins <= f.mins);

export function shuffled<T>(list: T[], seed: number): T[] {
  let s = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
/** Three at a time through a shuffled pool, wrapping round when it runs out. */
export function deal<T>(list: T[], seed: number, round: number, n = 3): T[] {
  if (list.length <= n) return list;
  const s = shuffled(list, seed);
  return Array.from({ length: n }, (_, i) => s[(round * n + i) % s.length]);
}

/** Their own meals first (newest first), then saved templates, then ideas, then plain foods. */
export function suggest(q: string, mine: Meal[], saved: { name: string; kcal?: number; p?: number }[], ideas: Idea[], foods: Food[], max = 6): Suggestion[] {
  const needle = q.trim().toLowerCase(); if (needle.length < 2) return [];
  const all: Suggestion[] = [
    ...[...mine].sort((a, b) => b.date.localeCompare(a.date) || b.u - a.u).map((m): Suggestion => ({ name: m.name, kcal: m.kcal, p: m.p, from: 'yours' })),
    ...saved.map((m): Suggestion => ({ name: m.name, kcal: m.kcal, p: m.p, from: 'saved' })),
    ...ideas.map((m): Suggestion => ({ name: m.n, kcal: m.kcal, p: m.p, from: 'ideas' })),
    ...foods.map((m): Suggestion => ({ name: m.n, kcal: m.kcal, p: m.p, from: 'foods', hint: m.serving })),
  ];
  const seen = new Set<string>(); const out: Suggestion[] = [];
  for (const s of all) {
    const k = s.name.toLowerCase(); if (seen.has(k) || !k.includes(needle)) continue;
    seen.add(k); out.push(s); if (out.length === max) break;
  }
  return out;
}

/** Totals from the meals that have numbers. Undefined, never zero, when none do. */
export function totals(meals: Meal[]) {
  const sum = (key: 'kcal' | 'p') => { const xs = meals.map((m) => m[key]).filter((x): x is number => x !== undefined); return { total: xs.length ? Math.round(xs.reduce((a, b) => a + b, 0)) : undefined, counted: xs.length }; };
  return { kcal: sum('kcal'), p: sum('p') };
}

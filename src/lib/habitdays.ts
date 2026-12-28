import { DAYS } from './date';
/** When a habit is due, read from its own words: "every Friday" is Fridays, "two evenings weekly" is twice a week, anything else is daily. */
export function habitDays(name: string): { days: number[]; per?: number } {
  const t = name.toLowerCase(); if (/\bweekdays?\b/.test(t)) return { days: [1, 2, 3, 4, 5] }; if (/\bweekends?\b/.test(t)) return { days: [0, 6] };
  const days = DAYS.flatMap((d, i) => (new RegExp(`\\b${d.toLowerCase()}s?\\b`).test(t) ? [i] : [])); if (days.length) return { days };
  if (!/\b(weekly|(every|each|a|per) week)\b/.test(t)) return { days: [] };
  const n = /\b(two|twice)\b/.test(t) ? 2 : /\bthree\b/.test(t) ? 3 : /\bfour\b/.test(t) ? 4 : 1; return { days: [], per: n };
}

import { add, daysInYear, make, type ISO } from '@/lib/date';
import type { Check, Habit, Log, LogKind, LogKinds, Slot, Tx, Workout } from '@/store/schema';

/** What the year is coloured by. Each lens turns a day into 0–1 plus a sentence; undefined = nothing logged. */
export interface Lens { id: string; name: string; slot: Slot; low: string; high: string; day: (d: ISO) => { t: number; say: string } | undefined }

export function lenses(d: { logs: Log[]; habits: Habit[]; checks: Check[]; workouts: Workout[]; tx: Tx[]; water: number; sleep: number; steps: number; money: (n: number) => string }): Lens[] {
  const by = <K extends LogKind>(k: K) => new Map(d.logs.filter((l) => l.kind === k).map((l) => [l.date, l.v as LogKinds[K]]));
  const mood = by('mood'); const sleep = by('sleep'); const water = by('water'); const steps = by('steps'); const read = by('read'); const journal = by('journal');
  const cap = (n: number) => Math.min(1, Math.max(0, n));
  const sum = <T extends { date: ISO }>(xs: T[], f: (x: T) => number) => { const m = new Map<ISO, number>(); for (const x of xs) m.set(x.date, (m.get(x.date) ?? 0) + f(x)); return m; };
  const moved = sum(d.workouts, (w) => w.mins); const spent = sum(d.tx.filter((t) => t.dir === 'out'), (t) => t.amount);
  const usual = [...spent.values()].sort((a, b) => a - b); const p90 = usual[Math.floor(usual.length * 0.9)] || 1;
  const words = ['rough', 'low', 'okay', 'good', 'great'];
  const list: Lens[] = [
    { id: 'mood', name: 'Mood', slot: 2, low: 'rough', high: 'great', day: (x) => { const v = mood.get(x); return v && { t: v.mood / 5, say: `mood ${words[v.mood - 1]}` }; } },
    { id: 'sleep', name: 'Sleep', slot: 6, low: 'under 5h', high: `${d.sleep}h or more`, day: (x) => { const v = sleep.get(x); if (!v) return; const h = ((v.wake - v.bed + 1440) % 1440) / 60; return { t: cap((h - 4) / (d.sleep - 4)), say: `${h.toFixed(1)}h of sleep` }; } },
    { id: 'move', name: 'Moved', slot: 1, low: '10 min', high: '60 min', day: (x) => { const v = moved.get(x); return v ? { t: cap(v / 60), say: `${v} min of movement` } : undefined; } },
    { id: 'steps', name: 'Steps', slot: 3, low: 'few', high: `${d.steps.toLocaleString()}+`, day: (x) => { const v = steps.get(x); return v && { t: cap(v.n / d.steps), say: `${v.n.toLocaleString()} steps` }; } },
    { id: 'water', name: 'Water', slot: 5, low: 'little', high: 'target met', day: (x) => { const v = water.get(x); return v && { t: cap(v.ml / d.water), say: `${v.ml} ml of water` }; } },
    { id: 'read', name: 'Reading', slot: 7, low: '5 min', high: '40 min', day: (x) => { const v = read.get(x); return v?.mins ? { t: cap(v.mins / 40), say: `${v.mins} min of reading` } : undefined; } },
    { id: 'spent', name: 'Spending', slot: 8, low: 'a little', high: 'a lot for you', day: (x) => { const v = spent.get(x); return v ? { t: cap(v / p90), say: `${d.money(v)} spent` } : undefined; } },
    { id: 'journal', name: 'Journal', slot: 4, low: '', high: 'written', day: (x) => (journal.has(x) ? { t: 1, say: 'journal written' } : undefined) },
  ];
  for (const h of d.habits.filter((x) => !x.archived).sort((a, b) => a.order - b.order)) {
    const mine = new Map(d.checks.filter((c) => c.habitId === h.id && c.state !== 'skip').map((c) => [c.date, c.state]));
    list.push({ id: `h:${h.id}`, name: h.name, slot: h.slot, low: 'tiny version', high: 'done', day: (x) => { const s = mine.get(x); return s ? { t: s === 'done' ? 1 : 0.45, say: s === 'done' ? `${h.name}: done` : `${h.name}: tiny version` } : undefined; } });
  }
  return list;
}

/** Packs spans into lanes so no two overlap. Returns lane index per item. */
export function lanes(spans: { from: number; to: number }[]): number[] {
  const ends: number[] = [];
  return spans.map((s) => { let l = ends.findIndex((e) => e < s.from); if (l < 0) l = ends.length; ends[l] = s.to; return l; });
}
export const yearDays = (y: number) => Array.from({ length: daysInYear(y) }, (_, i) => add(make(y, 1, 1), i));

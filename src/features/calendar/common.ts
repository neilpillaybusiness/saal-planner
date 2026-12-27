import type { Cat, Event, Slot } from '@/store/schema';
import { dom, mon3, month, type ISO } from '@/lib/date';

export const sortCats = (cats: Cat[]) => [...cats].sort((a, b) => a.order - b.order);
/** The category a typed #word means, else "Just me", else the first one. */
export function catFor(cats: Cat[], hint?: string): Cat | undefined {
  const h = hint?.toLowerCase();
  return (h ? sortCats(cats).find((c) => c.name.toLowerCase().startsWith(h) || c.id === h) : undefined) ?? cats.find((c) => c.id === 'me') ?? sortCats(cats)[0];
}
export type SlotOf = (e: Event) => Slot;
export const slotFinder = (cats: Cat[]): SlotOf => { const m = new Map(cats.map((c) => [c.id, c.slot])); return (e) => m.get(e.cat) ?? 1; };
/** "4 to 10 Jan", "28 Jun to 4 Jul" */
export function spanTitle(a: ISO, b: ISO): string {
  if (a === b) return `${dom(a)} ${mon3(month(a))}`;
  if (month(a) !== month(b)) return `${dom(a)} ${mon3(month(a))} to ${dom(b)} ${mon3(month(b))}`;
  return `${dom(a)} to ${dom(b)} ${mon3(month(b))}`;
}

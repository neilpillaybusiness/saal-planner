/** Debt payoff, month by month, in whole paise. Pure. */
import type { Debt } from '@/store/schema';

export type Order = 'smallest' | 'highest';
export interface Plan {
  /** null when the debts are not cleared within 100 years at this rate of payment */
  months: number | null;
  interest: number;
  /** names in the order they are cleared, with the month each one ends */
  cleared: { id: string; name: string; month: number }[];
}
const CAP = 1200;
const paise = (n: number) => Math.round(n * 100);
const interestOn = (bal: number, rate: number) => Math.round((bal * rate) / 1200);

/** Every month: interest is added, minimums are paid, and whatever is left of the fixed monthly budget goes to the first debt in line. */
export function payoff(debts: Debt[], extra: number, order: Order, onMonth?: (owed: number) => void): Plan {
  const live = debts.filter((d) => d.balance > 0)
    .map((d) => ({ id: d.id, name: d.name, rate: Math.max(0, d.rate), min: paise(Math.max(0, d.min)), bal: paise(d.balance) }))
    .sort((a, b) => (order === 'smallest' ? a.bal - b.bal || b.rate - a.rate : b.rate - a.rate || a.bal - b.bal));
  const budget = live.reduce((s, d) => s + d.min, 0) + paise(Math.max(0, extra));
  const cleared: Plan['cleared'] = [];
  let interest = 0;
  let month = 0;
  while (live.some((d) => d.bal > 0) && month < CAP) {
    month++;
    let pot = budget;
    for (const d of live) if (d.bal > 0) { const i = interestOn(d.bal, d.rate); d.bal += i; interest += i; }
    for (const d of live) { const pay = Math.min(d.min, d.bal, pot); d.bal -= pay; pot -= pay; }
    for (const d of live) { const pay = Math.min(d.bal, pot); d.bal -= pay; pot -= pay; }
    for (const d of live) if (d.bal === 0 && !cleared.some((c) => c.id === d.id)) cleared.push({ id: d.id, name: d.name, month });
    onMonth?.(live.reduce((s, d) => s + d.bal, 0) / 100);
    // Balances that only grow will never clear; stop before the numbers run away.
    if (live.reduce((s, d) => s + d.bal, 0) > 1e15) break;
  }
  const done = live.every((d) => d.bal === 0);
  return { months: done ? month : null, interest: interest / 100, cleared };
}
/** Debts whose minimum does not even pay the month's interest, so the balance grows. */
export const sinking = (debts: Debt[]) => debts
  .filter((d) => d.balance > 0 && paise(d.min) <= interestOn(paise(d.balance), d.rate))
  .map((d) => ({ debt: d, interest: interestOn(paise(d.balance), d.rate) / 100 }))
  .filter((x) => x.interest > 0 || x.debt.min <= 0);

export const spell = (months: number) => {
  const y = Math.floor(months / 12); const m = months % 12;
  const part = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  return y && m ? `${part(y, 'year')} ${part(m, 'month')}` : y ? part(y, 'year') : part(m, 'month');
};

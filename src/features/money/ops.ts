/** Writes that touch more than one record. */
import { money } from '@/lib/money';
import { MONTHS, today, type ISO } from '@/lib/date';
import { act, del, getOne, patch, put, uid } from '@/store/store';
import type { Pot, Tx } from '@/store/schema';
import { r2, SAVINGS, ym, type Due } from './money.logic';

const billTx = (billId: string, m: string) => `bill:${billId}:${m}`;

/** Marks a bill paid for its month and writes the matching expense; unmarking takes both back. */
export function togglePaid(d: Due) {
  const paid = { ...d.bill.paid };
  const id = billTx(d.bill.id, d.m);
  const name = `${d.bill.name}, ${MONTHS[Number(d.m.slice(5)) - 1]}`;
  if (paid[d.m]) {
    act(`Marked unpaid: ${name}`, () => { delete paid[d.m]; patch('bills', d.bill.id, { paid }); if (getOne('tx', id)) del('tx', id); });
    return;
  }
  const date = ym(today()) === d.m ? today() : d.date;
  act(`Paid ${name}: ${money(d.bill.amount)}`, () => {
    patch('bills', d.bill.id, { paid: { ...paid, [d.m]: 1 } });
    put('tx', { id, date, amount: d.bill.amount, dir: 'out', cat: d.bill.cat, note: d.bill.name } as Tx);
  });
}
/** Positive adds to the pot, negative takes out. Never takes more than is in it. */
export function movePot(pot: Pot, amount: number, date: ISO) {
  const by = r2(Math.max(amount, -pot.saved));
  if (!by) return;
  act(by > 0 ? `Added ${money(by)} to ${pot.name}` : `Took ${money(-by)} out of ${pot.name}`, () => {
    patch('pots', pot.id, { saved: r2(pot.saved + by) });
    put('tx', { id: `pot:${pot.id}:${uid()}`, date, amount: Math.abs(by), dir: by > 0 ? 'out' : 'in', cat: SAVINGS, note: pot.name } as Tx);
  });
}

/** A pot line's amount is part of the pot's total, so the two move together. */
function adjustPot(tx: Tx, amount: number) {
  const pot = tx.id.startsWith('pot:') ? getOne('pots', tx.id.split(':')[1]) : undefined;
  if (pot) patch('pots', pot.id, { saved: r2(Math.max(0, pot.saved + (tx.dir === 'out' ? 1 : -1) * (amount - tx.amount))) });
}
export function saveTx(before: Tx | undefined, next: Omit<Tx, 'id' | 'u'>) {
  if (before) adjustPot(before, next.amount);
  put('tx', { ...next, id: before?.id });
}
/** Deleting a bill payment unmarks the bill; deleting a pot line gives the pot its old total back. */
export function removeTx(tx: Tx) {
  act('Deleted entry', () => {
    const [kind, billId, m] = tx.id.split(':');
    const bill = kind === 'bill' ? getOne('bills', billId) : undefined;
    if (bill) { const paid = { ...bill.paid }; delete paid[m]; patch('bills', bill.id, { paid }); }
    adjustPot(tx, 0);
    del('tx', tx.id);
  });
}

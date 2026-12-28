/** All money sums. Pure: no store, no React. Amounts are rounded to paise so floats never leak into totals. */
import { add, addMonths, daysInMonth, diff, dom, FIRST, make, month, MONTHS, year, type ISO } from '@/lib/date';
import type { Bill, Budget, Pot, Tx } from '@/store/schema';

export const OUT_CATS = ['Food', 'Eating out', 'Rent', 'Transport', 'Home', 'Health', 'Shopping', 'Fun', 'Family', 'Travel', 'Subscriptions', 'Learning', 'Business', 'Other'];
export const IN_CATS = ['Salary', 'Client', 'Gift', 'Interest', 'Other'];
/** Money moved into or out of a pot. It is set aside, not spent. */
export const SAVINGS = 'Savings';

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
export const total = (xs: number[]) => r2(xs.reduce((a, b) => a + b, 0));
/** 'YYYY-MM' */
export const ym = (iso: ISO) => iso.slice(0, 7);
export const shiftYm = (m: string, n: number) => ym(addMonths(`${m}-01`, n));
export const monthName = (m: string, withYear = false) => MONTHS[Number(m.slice(5)) - 1] + (withYear ? ` ${m.slice(0, 4)}` : '');
export const monthDays = (m: string) => daysInMonth(Number(m.slice(0, 4)), Number(m.slice(5)));
const monthsApart = (a: ISO, b: ISO) => (year(a) - year(b)) * 12 + month(a) - month(b);

export const inMonth = (tx: Tx[], m: string) => tx.filter((t) => ym(t.date) === m);
export const spentOf = (tx: Tx[]) => total(tx.filter((t) => t.dir === 'out' && t.cat !== SAVINGS).map((t) => t.amount));
export const incomeOf = (tx: Tx[]) => total(tx.filter((t) => t.dir === 'in' && t.cat !== SAVINGS).map((t) => t.amount));

// ---- bills ----------------------------------------------------------------
const STEP = { month: 1, quarter: 3, year: 12 } as const;
/** The date a bill falls due in month m, or null. Day 31 lands on the last day of a short month. */
export function dueIn(bill: Bill, m: string): ISO | null {
  const gap = monthsApart(`${m}-01`, bill.from);
  if (gap < 0 || gap % STEP[bill.every] !== 0) return null;
  return make(Number(m.slice(0, 4)), Number(m.slice(5)), Math.min(Math.max(1, bill.day), monthDays(m)));
}
export interface Due { bill: Bill; date: ISO; m: string; paid: boolean }
export const duesIn = (bills: Bill[], m: string): Due[] => bills
  .flatMap((bill) => { const date = dueIn(bill, m); return date ? [{ bill, date, m, paid: !!bill.paid?.[m] }] : []; })
  .sort((a, b) => a.date.localeCompare(b.date) || a.bill.name.localeCompare(b.bill.name));
/** Unpaid bills from the start of this month up to `days` days after `date`, overdue ones included. */
export function dueSoon(bills: Bill[], date: ISO, days = 3): Due[] {
  const until = add(date, days);
  const months = ym(until) === ym(date) ? [ym(date)] : [ym(date), ym(until)];
  return months.flatMap((m) => duesIn(bills, m)).filter((d) => !d.paid && d.date <= until);
}
export const monthlyCost = (b: Bill) => r2(b.amount / STEP[b.every]);
export const yearlyCost = (b: Bill) => r2((b.amount * 12) / STEP[b.every]);
export function subscriptions(bills: Bill[]) {
  const subs = bills.filter((b) => b.cat === 'Subscriptions');
  const yearly = total(subs.map(yearlyCost));
  return { count: subs.length, monthly: r2(yearly / 12), yearly };
}

// ---- pots -----------------------------------------------------------------
/** Net money put into a pot by ledger lines, keyed by the `pot:<id>:` prefix. */
export const potTx = (tx: Tx[], potId: string) => tx.filter((t) => t.id.startsWith(`pot:${potId}:`));
export const netMoved = (tx: Tx[]) => total(tx.filter((t) => t.cat === SAVINGS).map((t) => (t.dir === 'out' ? t.amount : -t.amount)));
export const monthsLeft = (due: ISO, date: ISO) => Math.max(1, monthsApart(due, date));
export function potPlan(pot: Pot, tx: Tx[], date: ISO) {
  const mine = potTx(tx, pot.id);
  const movedThisMonth = netMoved(inMonth(mine, ym(date)));
  const left = r2(Math.max(0, pot.target - pot.saved));
  // Planned from what was saved when the month began, so adding money does not move the goalposts mid-month.
  const atStart = Math.max(0, pot.target - (pot.saved - movedThisMonth));
  const needed = pot.due ? Math.ceil(atStart / monthsLeft(pot.due, date)) : null;
  const since = add(date, -90);
  const pace = r2(Math.max(0, netMoved(mine.filter((t) => t.date > since && t.date <= date))) / 3);
  const arrives = left <= 0 || pace <= 0 ? null : addMonths(date, Math.ceil(left / pace));
  return { left, needed, movedThisMonth, pace, arrives, late: !!pot.due && left > 0 && pot.due < date };
}
/** What the pots claim from this month: money already moved, plus what is still to move to stay on schedule. */
export function potClaim(pots: Pot[], tx: Tx[], date: ISO) {
  const thisMonth = inMonth(tx, ym(date));
  const still = total(pots.map((p) => { const x = potPlan(p, tx, date); return x.needed === null ? 0 : Math.min(x.left, Math.max(0, x.needed - x.movedThisMonth)); }));
  return r2(netMoved(thisMonth) + still);
}

// ---- safe to spend --------------------------------------------------------
export interface Safe {
  income: number; expected: false | 'last' | 'usual'; billsDue: number; pots: number; spent: number;
  left: number; daysLeft: number; perDay: number;
}
/**
 * (income so far or expected − bills still due − pot contributions − spent) ÷ days left, today included.
 * "Expected" is last month's income, or the usual income from settings when there is no last month, used until this month has brought in as much.
 */
export function safeToSpend(tx: Tx[], bills: Bill[], pots: Pot[], date: ISO, usual = 0): Safe {
  const m = ym(date);
  const now = inMonth(tx, m);
  const soFar = incomeOf(now);
  const before = incomeOf(inMonth(tx, shiftYm(m, -1)));
  const income = Math.max(soFar, before || usual);
  const billsDue = total(duesIn(bills, m).filter((d) => !d.paid).map((d) => d.bill.amount));
  const claim = potClaim(pots, tx, date);
  const spent = spentOf(now);
  const left = r2(income - billsDue - claim - spent);
  const daysLeft = monthDays(m) - dom(date) + 1;
  // Rounded down, so the daily figure never promises more than there is.
  return { income, expected: income > soFar && (before ? 'last' : 'usual'), billsDue, pots: claim, spent, left, daysLeft, perDay: left > 0 ? Math.floor(left / daysLeft) : 0 };
}
export function working(s: Safe, f: (n: number) => string, date: ISO) {
  const inc = s.expected ? `${f(s.income)} expected (${s.expected === 'last' ? `as in ${monthName(shiftYm(ym(date), -1))}` : 'your usual month'})` : `${f(s.income)} in`;
  return `${inc} − ${f(s.billsDue)} bills due − ${f(s.pots)} to pots − ${f(s.spent)} spent = ${f(s.left)}, over ${s.daysLeft} ${s.daysLeft === 1 ? 'day' : 'days'}`;
}

// ---- month view -----------------------------------------------------------
export interface CatRow { cat: string; spent: number; limit?: number }
/** Spending by category, biggest first. Categories with a budget but no spending are kept. */
export function byCategory(tx: Tx[], budgets: Budget[]): CatRow[] {
  const sum = new Map<string, number>();
  for (const t of tx) if (t.dir === 'out' && t.cat !== SAVINGS) sum.set(t.cat, r2((sum.get(t.cat) ?? 0) + t.amount));
  for (const b of budgets) if (b.limit > 0 && !sum.has(b.cat)) sum.set(b.cat, 0);
  return [...sum].map(([cat, spent]) => ({ cat, spent, limit: budgets.find((b) => b.cat === cat && b.limit > 0)?.limit }))
    .sort((a, b) => b.spent - a.spent || a.cat.localeCompare(b.cat));
}
/** Last month against this one, up to the same day when the month is still running. */
export function compare(tx: Tx[], m: string, date: ISO, f: (n: number) => string): string {
  const running = m === ym(date);
  const prev = shiftYm(m, -1);
  const upTo = running ? dom(date) : 31;
  const now = inMonth(tx, m).filter((t) => dom(t.date) <= upTo);
  const then = inMonth(tx, prev).filter((t) => dom(t.date) <= upTo || (running && dom(date) === monthDays(m)));
  const a = spentOf(now); const b = spentOf(then);
  if (!b && m === ym(FIRST)) return `${monthName(shiftYm(m, 1))} is the first month with something to compare against.`;
  if (!b) return `Nothing recorded for ${running ? 'the same days of ' : ''}${monthName(prev)}, so there is nothing to compare yet.`;
  const by = running ? ' by the same day' : '';
  const d = r2(a - b);
  const head = d === 0 ? `Spending matches ${monthName(prev)}${by}.` : `${f(Math.abs(d))} ${d > 0 ? 'more' : 'less'} spent than in ${monthName(prev)}${by}.`;
  const cats = new Map<string, number>();
  for (const r of byCategory(now, [])) cats.set(r.cat, r.spent);
  for (const r of byCategory(then, [])) cats.set(r.cat, r2((cats.get(r.cat) ?? 0) - r.spent));
  const big = [...cats].sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]))[0];
  return big && big[1] !== 0 ? `${head} Biggest change: ${big[0]}, ${big[1] > 0 ? 'up' : 'down'} ${f(Math.abs(big[1]))}.` : head;
}
/** Ledger pages: newest day first. */
export function byDay(tx: Tx[]) {
  const days = new Map<ISO, Tx[]>();
  for (const t of [...tx].sort((a, b) => b.date.localeCompare(a.date) || b.u - a.u)) days.set(t.date, [...(days.get(t.date) ?? []), t]);
  return [...days].map(([date, rows]) => ({ date, rows, out: spentOf(rows), in: incomeOf(rows) }));
}
export const daysUntil = (d: ISO, from: ISO) => diff(d, from);

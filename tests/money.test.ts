import { describe, expect, it, vi } from 'vitest';
import type { Bill, Debt, Pot, Tx } from '@/store/schema';
import { byCategory, compare, dueIn, dueSoon, potPlan, safeToSpend, subscriptions, total } from '../src/features/money/money.logic';
import { payoff, sinking, spell } from '../src/features/money/debt.logic';

vi.stubGlobal('window', {});
const tx = (date: string, amount: number, dir: Tx['dir'] = 'out', cat = 'Food', id = date + amount + cat): Tx => ({ id, u: 1, date, amount, dir, cat });
const bill = (p: Partial<Bill>): Bill => ({ id: 'b', u: 1, name: 'Rent', amount: 1000, day: 1, every: 'month', from: '2026-01-01', cat: 'Rent', ...p });
const pot = (p: Partial<Pot>): Pot => ({ id: 'p', u: 1, name: 'Trip', target: 6000, saved: 0, slot: 1, ...p });
const debt = (p: Partial<Debt>): Debt => ({ id: 'd', u: 1, name: 'Card', balance: 1000, rate: 12, min: 100, ...p });
const f = (n: number) => `Rs ${n}`;

describe('rounding', () => {
  it('adds paise without float drift', () => expect(total([0.1, 0.2])).toBe(0.3));
});

describe('bills', () => {
  it('puts the 31st on the last day of a short month', () => {
    expect(dueIn(bill({ day: 31 }), '2027-02')).toBe('2027-02-28');
    expect(dueIn(bill({ day: 31 }), '2028-02')).toBe('2028-02-29');
    expect(dueIn(bill({ day: 31 }), '2027-04')).toBe('2027-04-30');
  });
  it('repeats quarterly and yearly from the first month', () => {
    const q = bill({ every: 'quarter', from: '2026-11-01' });
    expect([dueIn(q, '2027-01'), dueIn(q, '2027-02'), dueIn(q, '2027-05')]).toEqual([null, '2027-02-01', '2027-05-01']);
    const y = bill({ every: 'year', from: '2026-03-01' });
    expect([dueIn(y, '2027-03'), dueIn(y, '2027-04'), dueIn(y, '2025-03')]).toEqual(['2027-03-01', null, null]);
  });
  it('finds overdue and next-three-days bills across a month end, skipping paid ones', () => {
    const list = [bill({ id: 'a', day: 2 }), bill({ id: 'b', day: 28 }), bill({ id: 'c', day: 29, paid: { '2026-12': 1 } })];
    expect(dueSoon(list, '2026-12-30').map((d) => [d.bill.id, d.date])).toEqual([['a', '2026-12-02'], ['b', '2026-12-28'], ['a', '2027-01-02']]);
  });
  it('totals subscriptions for a year', () => {
    const s = subscriptions([bill({ cat: 'Subscriptions', amount: 2000 }), bill({ cat: 'Subscriptions', amount: 4080, every: 'year' }), bill({})]);
    expect(s).toEqual({ count: 2, monthly: 2340, yearly: 28080 });
  });
});

describe('pots', () => {
  it('splits what is left over the months left', () => expect(potPlan(pot({ saved: 1000, due: '2027-05-01' }), [], '2026-12-27').needed).toBe(1000));
  it('keeps the monthly figure steady after money is added', () => {
    const moved = [tx('2026-12-10', 1000, 'out', 'Savings', 'pot:p:1')];
    expect(potPlan(pot({ saved: 1000, due: '2027-06-01' }), moved, '2026-12-27')).toMatchObject({ needed: 1000, movedThisMonth: 1000 });
  });
  it('projects a date from the last 90 days, and gives none without money added', () => {
    const moved = [tx('2026-11-10', 1500, 'out', 'Savings', 'pot:p:1'), tx('2026-12-10', 1500, 'out', 'Savings', 'pot:p:2')];
    expect(potPlan(pot({ saved: 3000 }), moved, '2026-12-27').arrives).toBe('2027-03-27');
    expect(potPlan(pot({}), [], '2026-12-27')).toMatchObject({ needed: null, arrives: null });
  });
  it('is done at or past the target', () => expect(potPlan(pot({ saved: 7000, due: '2027-05-01' }), [], '2026-12-27')).toMatchObject({ left: 0, needed: 0 }));
});

describe('safe to spend', () => {
  it('is zero with nothing recorded', () => expect(safeToSpend([], [], [], '2026-12-27')).toMatchObject({ left: 0, perDay: 0, daysLeft: 5 }));
  it('takes off unpaid bills, pot money and spending, then rounds down', () => {
    const s = safeToSpend([tx('2026-12-01', 10000, 'in', 'Salary'), tx('2026-12-02', 1000)], [bill({ amount: 2000 })], [pot({ target: 3000, due: '2027-03-01' })], '2026-12-27');
    expect(s).toMatchObject({ income: 10000, billsDue: 2000, pots: 1000, spent: 1000, left: 6000, daysLeft: 5, perDay: 1200 });
  });
  it('does not count money moved to a pot twice', () => {
    const s = safeToSpend([tx('2026-12-01', 5000, 'in', 'Salary'), tx('2026-12-03', 1000, 'out', 'Savings', 'pot:p:1')], [], [pot({ saved: 1000, due: '2027-06-01' })], '2026-12-27');
    expect(s).toMatchObject({ pots: 1000, spent: 0, left: 4000 });
  });
  it('uses last month as the expected income until this month passes it', () => {
    const s = safeToSpend([tx('2026-11-28', 9000, 'in', 'Salary'), tx('2026-12-05', 100, 'in', 'Interest')], [], [], '2026-12-27');
    expect(s).toMatchObject({ income: 9000, expected: 'last' });
  });
  it('goes negative honestly and never offers a negative daily figure', () => expect(safeToSpend([tx('2026-12-02', 700)], [], [], '2026-12-27')).toMatchObject({ left: -700, perDay: 0 }));
  it('has one day left on the last day', () => expect(safeToSpend([tx('2026-12-01', 100, 'in')], [], [], '2026-12-31')).toMatchObject({ daysLeft: 1, perDay: 100 }));
});

describe('month view', () => {
  it('sorts categories and keeps budgets with no spending', () => {
    expect(byCategory([tx('2026-12-01', 10), tx('2026-12-02', 50, 'out', 'Fun')], [{ id: 'x', u: 1, cat: 'Rent', limit: 100 }]).map((r) => r.cat)).toEqual(['Fun', 'Food', 'Rent']);
  });
  it('compares to the same day of last month, in words', () => {
    const t = [tx('2026-11-03', 500), tx('2026-11-29', 9000), tx('2026-12-03', 200)];
    expect(compare(t, '2026-12', '2026-12-27', f)).toBe('Rs 300 less spent than in November by the same day. Biggest change: Food, down Rs 300.');
    expect(compare([], '2026-12', '2026-12-27', f)).toContain('nothing to compare');
  });
});

describe('debts', () => {
  it('charges real monthly interest', () => {
    // 1000 at 12% a year, paying 500: 10.00 + 5.10 + 0.15 interest
    expect(payoff([debt({ min: 500 })], 0, 'smallest')).toMatchObject({ months: 3, interest: 15.25 });
  });
  it('highest rate first never costs more than smallest first', () => {
    const two = [debt({ id: 'small', name: 'Small', balance: 2000, rate: 6, min: 100 }), debt({ id: 'dear', name: 'Dear', balance: 20000, rate: 36, min: 700 })];
    const s = payoff(two, 1000, 'smallest'); const h = payoff(two, 1000, 'highest');
    expect(s.cleared[0].id).toBe('small'); expect(h.cleared[0].id).toBe('dear');
    expect(h.interest).toBeLessThan(s.interest);
  });
  it('reports a minimum that does not cover interest', () => {
    const bad = debt({ balance: 100000, rate: 36, min: 1000 });
    expect(sinking([bad])[0].interest).toBe(3000);
    expect(payoff([bad], 0, 'highest').months).toBeNull();
    expect(payoff([bad], 5000, 'highest').months).not.toBeNull();
  });
  it('reports what is still owed after each month without changing the plan', () => {
    const owed: number[] = [];
    const plan = payoff([debt({ min: 500 })], 0, 'smallest', (n) => owed.push(n));
    expect(owed).toHaveLength(plan.months!);
    expect(owed.at(-1)).toBe(0);
    expect(plan).toEqual(payoff([debt({ min: 500 })], 0, 'smallest'));
  });
  it('handles no debt and no interest', () => {
    expect(payoff([], 0, 'smallest')).toMatchObject({ months: 0, interest: 0 });
    expect(payoff([debt({ rate: 0 })], 0, 'smallest')).toMatchObject({ months: 10, interest: 0 });
    expect(sinking([debt({ rate: 0, min: 50 })])).toEqual([]);
  });
  it('spells months', () => expect([spell(1), spell(12), spell(27)]).toEqual(['1 month', '1 year', '2 years 3 months']));
});

describe('compare in January', () => {
  it('never names a month from another year', () => {
    expect(compare([], '2027-01', '2027-01-01', String)).not.toContain('December');
  });
});

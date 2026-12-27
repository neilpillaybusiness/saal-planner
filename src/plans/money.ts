import { define, one, numQ, opts, clamp, big, money, moves, keep, rank, score } from './shared';
import { num, str, type Answers, type Ctx, type Figure, type Move, type Option, type PlanResult, type Question } from './types';

const M = 1e12;
const questions: Question[] = [
  one('kind', 'How does money arrive?', opts(['fixed', 'About the same every month'], ['irregular', 'It goes up and down'])),
  numQ('income', 'Take-home in a normal month', 0, M, { optional: true, preset: (c) => c.avg.incomePerMonth, help: 'A rough figure is fine. Leave it empty to get shares instead of amounts.' }),
  numQ('low', 'Take-home in a poor month', 0, M, { optional: true, when: (a) => str(a, 'kind') === 'irregular' }),
  numQ('fixed', 'Rent, EMIs and fixed bills a month', 0, M, { optional: true }),
  numQ('needs', 'Food, travel and other needs a month', 0, M, { optional: true }),
  numQ('savings', 'Savings you could reach within a week', 0, M, { optional: true }),
  one('debt', 'Debts, not counting a home loan', opts(['none', 'None'], ['low', 'Yes, under 10% interest'], ['mid', 'Yes, 10 to 20%'], ['high', 'Yes, over 20%, such as cards or quick loans'])),
  numQ('owed', 'Roughly how much is owed?', 0, M, { optional: true, when: (a) => ['low', 'mid', 'high'].includes(str(a, 'debt')) }),
  numQ('deps', 'People who depend on your income', 0, 10),
  one('job', 'How secure is the income?', opts(['stable', 'Very secure'], ['ok', 'Reasonably secure'], ['shaky', 'Could stop without much warning'])),
  one('aim', 'What do you want most from this?', opts(['runout', 'Stop running out before month end'], ['cushion', 'An emergency fund'], ['debt', 'Be out of debt'], ['save', 'Save for something'], ['invest', 'Start investing'], ['smooth', 'Make uneven income feel steady'])),
  numQ('goalAmt', 'How much does it cost?', 0, M, { optional: true, when: (a) => str(a, 'aim') === 'save' }),
  numQ('goalMonths', 'In how many months do you want it?', 1, 120, { optional: true, when: (a) => str(a, 'aim') === 'save' }),
  one('track', 'How much tracking will you honestly do?', opts(['daily', 'A minute a day'], ['weekly', 'Once a week'], ['never', 'None, make it automatic'])),
];

export const cushionMonths = (job: string, deps: number, irregular: boolean) =>
  clamp(3 + (job === 'shaky' ? 2 : job === 'ok' ? 1 : 0) + (deps >= 3 ? 2 : deps >= 1 ? 1 : 0) + (irregular ? 1 : 0), 3, 9);

/** 50/30/20, bent by what needs really cost. Returns whole percentages adding to 100. */
export function split(needShare: number): { needs: number; wants: number; save: number } {
  const needs = clamp(Math.round(needShare), 0, 100);
  if (needs <= 50) return { needs: 50, wants: 30, save: 20 };
  const save = Math.min(20, Math.floor((100 - needs) * 0.4));
  return { needs, wants: 100 - needs - save, save };
}

/** Months to clear a balance at a fixed payment. undefined when the payment never clears it. */
export function payoffMonths(balance: number, yearlyRate: number, payment: number): number | undefined {
  const r = yearlyRate / 12;
  if (balance <= 0) return 0;
  if (payment <= balance * r) return undefined;
  return Math.ceil(r === 0 ? balance / payment : -Math.log(1 - (r * balance) / payment) / Math.log(1 + r) - 1e-9);
}

const RATE: Record<string, number> = { low: 0.08, mid: 0.15, high: 0.3 };

function facts(a: Answers) {
  const irregular = str(a, 'kind') === 'irregular';
  const income = num(a, 'income') > 0 ? num(a, 'income') : undefined;
  const low = num(a, 'low') > 0 ? num(a, 'low') : undefined;
  /* With uneven income, plan on the poor month (or three quarters of normal). */
  const wage = irregular ? (low !== undefined ? Math.min(low, income ?? low) : income && Math.round(income * 0.75)) : income;
  const essentials = num(a, 'fixed') + num(a, 'needs') > 0 ? num(a, 'fixed') + num(a, 'needs') : undefined;
  const known = wage !== undefined && essentials !== undefined;
  const short = known && essentials >= wage;
  const share = known ? (essentials / wage) * 100 : 50;
  const sp = split(share);
  const save = short ? 0 : wage !== undefined ? Math.floor((wage * sp.save) / 100) : undefined;
  const deps = num(a, 'deps');
  const job = str(a, 'job', 'ok');
  const months = cushionMonths(job, deps, irregular);
  const savings = typeof a.savings === 'number' ? a.savings : undefined;
  const debt = str(a, 'debt', 'none');
  const debtFirst = debt === 'high' || debt === 'mid';
  return {
    irregular, income, low, wage, essentials, known, short, share, sp, save, deps, job, months, savings, debt, debtFirst,
    owed: num(a, 'owed') > 0 && debt !== 'none' ? num(a, 'owed') : undefined,
    target: essentials !== undefined ? essentials * months : undefined,
    aim: str(a, 'aim', 'cushion'), track: str(a, 'track', 'weekly'),
    goalAmt: num(a, 'goalAmt') > 0 ? num(a, 'goalAmt') : undefined,
    goalMonths: num(a, 'goalMonths') > 0 ? num(a, 'goalMonths') : undefined,
  };
}
type F = ReturnType<typeof facts>;

function figures(f: F, ctx: Ctx): Figure[] {
  const m = (n: number) => money(n, ctx);
  const out: Figure[] = [];
  if (f.known) {
    out.push({ label: 'Needs as a share of income', value: `${Math.round(f.share)}%`, how: `${m(f.essentials!)} of fixed costs and needs ÷ ${m(f.wage!)} ${f.irregular ? 'planning income' : 'take-home'}` });
  }
  out.push(f.short
    ? { label: 'Gap each month', value: m(f.essentials! - f.wage!), how: `${m(f.essentials!)} of needs less ${m(f.wage!)} coming in` }
    : { label: 'Split to start with', value: `${f.sp.needs} / ${f.sp.wants} / ${f.sp.save}`, how: f.known && f.share > 50 ? `needs, wants, saving. 50/30/20 bent to fit: needs take ${f.sp.needs}%, saving is 40% of what is left, capped at 20` : 'needs, wants, saving. The usual 50/30/20 starting point' });
  if (!f.short && f.save !== undefined) out.push({ label: 'Safe to set aside a month', value: m(f.save), how: `${m(f.wage!)} × ${f.sp.save}%` });
  const starter = f.debtFirst && f.essentials !== undefined;
  if (!f.short) out.push(f.target !== undefined
    ? { label: starter ? 'Cushion before the debt' : 'Emergency fund', value: m(starter ? f.essentials! : f.target), how: starter ? `1 month of needs now. The full ${f.months} months, ${m(f.target)}, comes after the debt` : `${f.months} months × ${m(f.essentials!)} of needs` }
    : { label: 'Emergency fund', value: `${f.months} months of needs`, how: `3 months, plus more for job security, dependants (${f.deps}) and uneven income` });
  if (f.target !== undefined && f.savings !== undefined && f.save) {
    const goalFund = starter ? f.essentials! : f.target;
    const gapAmt = Math.max(0, goalFund - f.savings);
    out.push({ label: 'Months to fill it', value: gapAmt === 0 ? 'Already full' : big(Math.ceil(gapAmt / f.save)), how: `(${m(goalFund)} less ${m(f.savings)} saved) ÷ ${m(f.save)} a month` });
  }
  if (f.debtFirst && f.owed !== undefined && f.save) {
    const n = payoffMonths(f.owed, RATE[f.debt], f.save);
    out.splice(2, 0, { label: 'Debt cleared in', value: n === undefined ? 'Not at this rate' : `${n} months`, how: `${m(f.owed)} at about ${Math.round(RATE[f.debt] * 100)}% a year, paying ${m(f.save)} a month on top of minimums, once the cushion is in place` });
  }
  if (f.aim === 'save' && f.goalAmt !== undefined) {
    const mo = f.goalMonths ?? (f.save ? Math.ceil(f.goalAmt / f.save) : 12);
    const per = Math.ceil(f.goalAmt / mo);
    out.splice(2, 0, { label: 'For the thing you are saving for', value: `${m(per)} a month`, how: `${m(f.goalAmt)} ÷ ${mo} months${f.save !== undefined ? `. You have ${m(f.save)} a month to save` : ''}` });
  }
  if (f.irregular && f.wage !== undefined) out.splice(1, 0, { label: 'Pay yourself', value: `${m(f.wage)} a month`, how: f.low !== undefined ? 'your poor-month figure' : `${m(f.income!)} × 75%, a stand-in for a poor month` });
  if (out.length < 3) out.push({ label: 'Check in', value: f.track === 'daily' ? 'Each day' : f.track === 'never' ? 'Once a month' : 'Once a week', how: 'matched to how much tracking you said you will do' });
  return out;
}

function parts(f: F, ctx: Ctx) {
  const m = (n: number) => money(n, ctx);
  const day = f.irregular ? 'the day money lands' : 'payday';
  const triage: Move | false = f.short && { title: 'Pay in this order', detail: 'Food and rent first, then power, water and medicine, then minimum payments, then everything else. If something cannot be paid, ring them before the due date and ask for a plan.', because: 'Your needs are more than what comes in', add: { kind: 'task', title: 'List every bill with its due date', inDays: 1, pri: 1 } };
  const gapMove: Move | false = f.short && { title: 'Work both sides of the gap', detail: 'Cut or renegotiate the largest fixed cost, and look for one extra source of income. Small cuts alone rarely close a gap this shape.', add: { kind: 'task', title: 'Ring about the biggest fixed cost', inDays: 3, pri: 1 } };
  const cushionName = f.debtFirst ? 'Starter cushion' : 'Emergency fund';
  const cushionTarget = f.debtFirst ? f.essentials : f.target;
  const cushion: Move | false = !f.short && {
    title: f.debtFirst ? 'First, one month of needs as a cushion' : `Build ${f.months} months of needs`,
    detail: f.debtFirst ? 'Enough that a repair does not go straight back on a card. Then every spare amount goes at the debt.' : `Keep it somewhere safe you can reach in a day or two, apart from spending money.`,
    because: f.job === 'shaky' ? 'You said the income could stop without warning' : f.deps > 0 ? `You said ${f.deps === 1 ? 'one person depends' : `${f.deps} people depend`} on you` : undefined,
    add: cushionTarget !== undefined ? { kind: 'pot', name: cushionName, target: Math.round(cushionTarget) } : { kind: 'task', title: 'Open a separate place for emergency money', inDays: 5, pri: 2 },
  };
  const debt: Move | false = f.debt !== 'none' && {
    title: f.short ? 'Pay the minimums for now' : f.debtFirst ? 'Then clear the dearest debt' : 'Keep paying the cheap debt as agreed',
    detail: f.short ? 'Extra payments wait until the gap is closed. Ask lenders about a lower rate or a longer term.' : f.debtFirst ? 'Pay every minimum, and put all extra on the highest rate. When it is gone, move that payment to the next one.' : 'The rate is low enough that saving alongside it is reasonable. Do not miss payments.',
    because: f.debt === 'high' ? 'You said some of it charges over 20%' : f.debt === 'mid' ? 'You said the rate is 10 to 20%' : 'You said the rate is under 10%',
    add: { kind: 'task', title: 'Write down each debt, its rate and minimum', inDays: 2, pri: 1 },
  };
  const goal: Move | false = f.aim === 'save' && {
    title: 'A separate pot for the thing', detail: f.goalAmt !== undefined && f.save !== undefined && f.goalAmt / (f.goalMonths ?? 12) > f.save ? 'The date and the amount ask for more than you have spare. Move the date, trim the cost, or add income.' : 'Kept apart so it does not quietly get spent.',
    add: f.goalAmt !== undefined ? { kind: 'pot', name: 'Saving for it', target: Math.round(f.goalAmt), ...(f.goalMonths ? { months: f.goalMonths } : {}) } : { kind: 'task', title: 'Price the thing you are saving for', inDays: 3, pri: 2 },
  };
  const invest: Move | false = f.aim === 'invest' && { title: 'Investing comes after the cushion', detail: 'Once the emergency fund is full and costly debt is gone, learn how risk, fees and time work before putting money anywhere.', because: 'You said you want to start investing', add: { kind: 'task', title: 'Read up on investment risk and fees', inDays: 21, pri: 3 } };
  const wage: Move | false = f.irregular && { title: 'Pay yourself a wage', detail: `Everything goes into one holding account. On the 1st, move ${f.wage !== undefined ? m(f.wage) : 'a poor month’s amount'} to spending. Good months refill the holding account for thin ones.`, because: 'You said income goes up and down', add: { kind: 'event', title: 'Pay yourself the monthly wage', days: [1], start: 600, mins: 15, cat: 'me', weeks: 4 } };
  const auto: Move = { title: `Move saving out on ${day}`, detail: f.save ? `Set ${m(f.save)} to leave the account before you can spend it.` : f.short ? 'Not yet. Close the gap first, then start with even a very small amount.' : `Set ${f.sp.save}% to leave the account before you can spend it.`, add: { kind: 'task', title: `Set up an automatic transfer for ${day}`, inDays: 4, pri: 1 } };
  const check: Move = f.track === 'daily'
    ? { title: 'Note spending each evening', detail: 'One minute. Rough is fine.', because: 'You said a minute a day is fine', add: { kind: 'habit', name: 'Write down today’s spending', tiny: 'Just the biggest one', area: 'money', slot: 3 } }
    : f.track === 'weekly'
      ? { title: 'Ten minutes every Sunday', detail: 'Look at the week, move anything left over, note what surprised you.', because: 'You said once a week suits you', add: { kind: 'event', title: 'Money check', days: [0], start: 1080, mins: 15, cat: 'me' } }
      : { title: 'Automate and look monthly', detail: 'Bills on auto-pay, saving on auto-transfer, one glance at the balance a month.', because: 'You said you will not track', add: { kind: 'task', title: 'Put fixed bills on auto-pay', inDays: 7, pri: 2 } };
  const budget = (cat: string, limit: number | undefined): Move | false => limit !== undefined && limit > 0 && { title: `Cap ${cat.toLowerCase()} at ${m(limit)}`, detail: 'A ceiling for the month. Going over is information, so adjust it after the first month.', add: { kind: 'budget', cat, limit: Math.round(limit) } };
  const wantsAmt = f.wage !== undefined && !f.short ? Math.floor((f.wage * f.sp.wants) / 100) : undefined;
  const look: Move = { title: 'Find last month’s real figures', detail: 'Ten minutes with your bank and payment apps: what came in, what was fixed, what went on everything else.', add: { kind: 'task', title: 'Add up last month’s spending', inDays: 3, pri: 2 } };
  const later: Move = { title: 'Look again in three months', detail: 'Change the amounts to match what really happened. The first version is a guess.', add: { kind: 'task', title: 'Review the money plan', inDays: 90, pri: 3 } };
  return { look, later, triage, gapMove, cushion, debt, goal, invest, wage, auto, check, budget, wantsAmt, m };
}

function build(a: Answers, ctx: Ctx): PlanResult {
  const f = facts(a);
  const p = parts(f, ctx);
  const figs = figures(f, ctx);
  const needs = num(a, 'needs') > 0 ? num(a, 'needs') : undefined;
  const stages = f.short
    ? [{ when: 'This week', what: 'Order the bills and ring anyone you cannot pay.' }, { when: 'This month', what: 'Change one large fixed cost or add one source of income.' }, { when: 'After the gap closes', what: 'Start a small cushion.' }]
    : f.debtFirst
      ? [{ when: 'First', what: 'One month of needs set aside.' }, { when: 'Next', what: 'All spare money on the dearest debt.' }, { when: 'After that', what: `Grow the cushion to ${f.months} months.` }]
      : [{ when: 'Month 1', what: 'Set up the transfer and see what a normal month costs.' }, { when: 'Months 2 and 3', what: 'Adjust the limits to what really happens.' }, { when: 'From month 4', what: f.aim === 'invest' ? 'Fill the cushion, then start learning to invest.' : 'Keep going until the fund is full.' }];
  const lead = f.short ? 'Coming in is less than going out on needs, so this is about order and breathing room, not saving.' : '';

  const all: Option[] = [
    {
      id: 'split', name: 'A split that fits your costs', fits: 'You want a simple shape for the month without logging every item.',
      score: score(50, [[f.aim === 'cushion', 14], [f.aim === 'invest', 10], [f.aim === 'debt', 8], [f.track === 'weekly', 14], [f.known && f.share > 60, 6], [f.short, 30], [f.irregular, -8], [f.aim === 'runout', -6]]),
      summary: lead || `Needs ${f.sp.needs}%, wants ${f.sp.wants}%, saving ${f.sp.save}%, with the saving moved first.`,
      figures: figs, moves: moves(p.triage, p.gapMove, p.wage, p.cushion, p.debt, p.goal, p.invest, !f.short && p.auto, p.budget('Fun', p.wantsAmt), p.budget('Food', needs && Math.round(needs * 0.6)), p.check, p.look, p.later), stages,
    },
    {
      id: 'first', name: 'Pay yourself first', fits: 'You dislike tracking. Saving leaves first, the rest is yours to spend.',
      score: score(42, [[f.track === 'never', 40], [f.aim === 'save', 18], [f.aim === 'invest', 14], [f.aim === 'cushion', 8], [f.job === 'stable', 6], [f.short, -35], [f.aim === 'runout', -12], [f.irregular, -10], [f.track === 'daily', -10]]),
      summary: lead || `One transfer ${f.irregular ? 'when money lands' : 'on payday'} does the work. Whatever remains is spendable without guilt or a spreadsheet.`,
      figures: figs, moves: moves(p.triage, p.gapMove, p.wage, !f.short && p.auto, p.goal, p.cushion, p.debt, p.invest, p.check, { title: 'Raise it when income rises', detail: 'Add half of any lasting rise in income to the transfer before you get used to it.', add: { kind: 'task', title: 'Review the saving amount', inDays: 90, pri: 3 } }, p.look, p.later), stages,
    },
    {
      id: 'envelopes', name: 'Envelopes', fits: 'Money disappears and you want to see each pot run down.',
      score: score(36, [[f.aim === 'runout', 34], [f.track === 'daily', 24], [f.known && f.share > 75, 8], [f.debt === 'high', 8], [f.track === 'never', -28]]),
      summary: lead || 'Each kind of spending gets a fixed amount, in cash or a separate account. When it is empty, it is empty.',
      figures: figs, moves: moves(p.triage, p.gapMove, p.wage, p.budget('Food', needs && Math.round(needs * 0.6)), p.budget('Transport', needs && Math.round(needs * 0.25)), p.budget('Fun', p.wantsAmt), { title: 'Make the envelopes', detail: 'Food, travel, fun, and one for surprises. Fill them the day money arrives.', because: f.aim === 'runout' ? 'You said you run out before month end' : undefined, add: { kind: 'task', title: 'Set up spending envelopes', inDays: 2, pri: 1 } }, p.debt, p.cushion, p.check, p.look, p.later), stages,
    },
    {
      id: 'two', name: f.irregular ? 'Wage and buffer' : 'Two numbers only', fits: f.irregular ? 'Uneven income that needs to behave like a salary.' : 'You want to know one thing: how much is left to spend this week.',
      score: score(34, [[f.irregular, 34], [f.aim === 'smooth', 26], [f.aim === 'runout', 14], [f.track === 'weekly', 8], [f.short, -5]]),
      summary: '',
      figures: figs, moves: [],
    },
  ];

  const two = all[3];
  const weekly = p.wantsAmt !== undefined ? Math.floor(p.wantsAmt / 4.33) : undefined;
  two.summary = lead || `Saving and bills leave first. Then you watch just one figure: ${weekly !== undefined ? `${p.m(weekly)} to spend each week` : 'what you may spend each week'}.`;
  two.moves = moves(p.triage, p.wage, { title: weekly !== undefined ? `Spend up to ${p.m(weekly)} a week` : 'Set a weekly spending amount', detail: p.wantsAmt !== undefined ? `That is ${p.m(p.wantsAmt)} of wants ÷ 4.33 weeks. Move it to its own account or wallet each Monday.` : f.short ? 'Keep it to needs for now.' : `Take ${f.sp.wants}% of take-home and divide by 4.33.`, add: { kind: 'event', title: 'Top up this week’s spending', days: [1], start: 540, mins: 10, cat: 'me' } }, !f.short && p.auto, p.goal, p.cushion, p.debt, p.invest, p.check, p.look, p.later);

  return rank(all, keep<string>(
    f.short && 'Needs are higher than income. A free debt or money advice service can help you negotiate, and is worth contacting early.',
    f.debt === 'high' && 'With very high interest, avoid new borrowing to repay old. Free debt advice is available in many places.',
    !f.known && 'Amounts are missing, so this uses shares and months. Add income and costs to get real figures.',
    'This is general budgeting, not financial advice, and it recommends no products. Check interest rates and terms against your own papers.',
  ));
}

export const moneyPlan = define({ domain: 'money', name: 'Money', promise: 'Where each month’s money goes, and in what order.', minutes: 4, slot: 3, questions, build });

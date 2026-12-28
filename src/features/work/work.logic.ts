/** Sums and rules for content, clients and business numbers. Pure. */
import { add, diff, LAST, weekIn, startOfWeek, type ISO } from '@/lib/date';
import type { BizWeek, Content, Deal } from '@/store/schema';

export type Stage = Content['stage'];
export type Goal = NonNullable<Content['goal']>;
export const STAGES: { id: Stage; name: string }[] = [{ id: 'idea', name: 'Idea' }, { id: 'draft', name: 'Draft' }, { id: 'ready', name: 'Ready' }, { id: 'posted', name: 'Posted' }];
export const GOALS: { id: Goal; name: string; slot: 3 | 4 | 8; says: string }[] = [
  { id: 'reach', name: 'Reach', slot: 4, says: 'gets new people to see you' },
  { id: 'trust', name: 'Trust', slot: 3, says: 'shows you know your work' },
  { id: 'sell', name: 'Sell', slot: 8, says: 'asks for the order' },
];
/** Common channels and their character limits for one post. */
export const CHANNELS: Record<string, number | undefined> = {
  Instagram: 2200, LinkedIn: 3000, X: 280, Threads: 500, 'WhatsApp status': 700, YouTube: 5000, Newsletter: undefined, Blog: undefined,
};
export const limitFor = (channel: string) => Object.entries(CHANNELS).find(([k]) => k.toLowerCase() === channel.trim().toLowerCase())?.[1];
export const chars = (s: string) => [...s].length;

// ---- the next four weeks --------------------------------------------------
export function strip(items: Content[], from: ISO, most = 28) {
  const n = Math.min(most, diff(LAST, from) + 1);
  const days = Array.from({ length: n }, (_, i) => { const date = add(from, i); return { date, items: items.filter((c) => c.date === date) }; });
  let gap = { days: 0, from, to: from }; let run = 0;
  days.forEach((d, i) => {
    run = d.items.length ? 0 : run + 1;
    if (run > gap.days) gap = { days: run, from: days[i - run + 1].date, to: d.date };
  });
  return { days, gap, planned: days.reduce((s, d) => s + d.items.length, 0) };
}

// ---- balance --------------------------------------------------------------
export const MIX: Record<Goal, number> = { reach: 0.5, trust: 0.3, sell: 0.2 };
const NUDGE: Record<Goal, string> = {
  reach: 'Next, post something a stranger would pass on.',
  trust: 'Next, show your work: a before and after, or how you did one job.',
  sell: 'Next, ask for the order: say what you offer, the price and how to get it.',
};
export function balance(items: Content[]) {
  const last = items.filter((c) => c.stage === 'posted' && c.goal)
    .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || b.u - a.u).slice(0, 10);
  const count = { reach: 0, trust: 0, sell: 0 };
  for (const c of last) count[c.goal!]++;
  const n = last.length;
  if (!n) return { n, count, line: 'Give posted items a goal and the balance of reach, trust and sell shows here.', nudge: '' };
  const short = (Object.keys(MIX) as Goal[]).map((g) => [g, MIX[g] * n - count[g]] as const).sort((a, b) => b[1] - a[1])[0];
  return {
    n, count,
    line: `Last ${n === 1 ? 'post' : `${n} posts`}: ${count.reach} reach, ${count.trust} trust, ${count.sell} sell.`,
    nudge: short[1] >= 0.5 ? NUDGE[short[0]] : 'Close to a 5, 3, 2 mix. Carry on as you are.',
  };
}

// ---- idea finder ----------------------------------------------------------
export interface Idea { goal: Goal; kind: string; title: string; how: string }
/** Five at a time, moving through the list and wrapping round. */
export function pickIdeas(all: Idea[], goal: Goal, kind: string, page: number, n = 5): Idea[] {
  const pool = all.filter((i) => i.goal === goal && (!kind || i.kind === kind));
  if (pool.length <= n) return pool;
  return Array.from({ length: n }, (_, i) => pool[(page * n + i) % pool.length]);
}
/** "Show [a thing]" → ['Show ', 'a thing', '']: odd entries are blanks. */
export const blanks = (title: string) => title.split(/\[([^\]]*)\]/);
export const fill = (title: string, values: Record<number, string>) => blanks(title).map((p, i) => (i % 2 ? values[i]?.trim() || `[${p}]` : p)).join('');

// ---- clients --------------------------------------------------------------
export type DealStage = Deal['stage'];
export const DEAL_STAGES: { id: DealStage; name: string }[] = [{ id: 'lead', name: 'Lead' }, { id: 'talking', name: 'Talking' }, { id: 'proposal', name: 'Proposal' }, { id: 'won', name: 'Won' }, { id: 'lost', name: 'Lost' }];
export const WEIGHT = { lead: 0.1, talking: 0.25, proposal: 0.5 } as const;
export const isOpen = (d: Deal): d is Deal & { stage: keyof typeof WEIGHT } => d.stage in WEIGHT;
/** Open deals split into: chase now (most overdue first), no date set, and later. */
export function chase(deals: Deal[], date: ISO) {
  const open = deals.filter(isOpen);
  const by = (a: Deal, b: Deal) => (a.nextDate ?? '').localeCompare(b.nextDate ?? '') || (b.value ?? 0) - (a.value ?? 0);
  return {
    now: open.filter((d) => d.nextDate && d.nextDate <= date).sort(by),
    undated: open.filter((d) => !d.nextDate).sort(by),
    later: open.filter((d) => d.nextDate && d.nextDate > date).sort(by),
  };
}
export function weighted(deals: Deal[]) {
  const rows = (Object.keys(WEIGHT) as (keyof typeof WEIGHT)[]).map((stage) => {
    const value = deals.filter((d) => d.stage === stage).reduce((s, d) => s + (d.value ?? 0), 0);
    return { stage, value, weight: WEIGHT[stage], counts: Math.round(value * WEIGHT[stage]) };
  });
  return { rows, total: rows.reduce((s, r) => s + r.counts, 0) };
}
/** Days since the next step fell due, or since the deal was last edited. */
export const daysQuiet = (d: Deal, date: ISO, touched: ISO) => Math.max(0, diff(date, d.nextDate && d.nextDate <= date ? d.nextDate : touched));

export const TEMPLATES: { id: string; stage: keyof typeof WEIGHT; quiet: boolean; label: string; text: (name: string) => string }[] = [
  { id: 'lead', stage: 'lead', quiet: false, label: 'First hello', text: (n) => `Hi ${n}, good to connect. What are you working on just now, and where could I help?` },
  { id: 'lead-quiet', stage: 'lead', quiet: true, label: 'Lead gone quiet', text: (n) => `Hi ${n}, picking this up again. Is it still on your list? If the timing is wrong, tell me when to check back.` },
  { id: 'talking', stage: 'talking', quiet: false, label: 'After a chat', text: (n) => `Hi ${n}, thanks for the time. I will send the next step shortly. Anything you want me to include?` },
  { id: 'talking-quiet', stage: 'talking', quiet: true, label: 'Talks gone quiet', text: (n) => `Hi ${n}, we were part way through this. Would a 15 minute call this week help you decide?` },
  { id: 'proposal', stage: 'proposal', quiet: false, label: 'Proposal sent', text: (n) => `Hi ${n}, checking the proposal reached you. Happy to go through any part of it.` },
  { id: 'proposal-quiet', stage: 'proposal', quiet: true, label: 'Proposal unanswered', text: (n) => `Hi ${n}, following up on the proposal. Is it a yes, a no, or does something need to change? Any answer helps me plan.` },
];
export const QUIET_DAYS = 7;
export const suggested = (stage: keyof typeof WEIGHT, quietDays: number) => TEMPLATES.find((t) => t.stage === stage && t.quiet === quietDays >= QUIET_DAYS)!;

// ---- weekly numbers -------------------------------------------------------
/** The saved week that falls in the week starting `w`, even if it was saved when weeks began on another day. */
export const rowFor = (all: BizWeek[], w: ISO, weekStart: number) => all.find((r) => r.week === w) ?? all.find((r) => startOfWeek(add(r.week, 3), weekStart) === w);
/** First days of the weeks, oldest first, ending with this week. */
export const weeks = (date: ISO, weekStart = 1, n = 12) => Array.from({ length: n }, (_, i) => add(startOfWeek(date, weekStart), (i - n + 1) * 7)).filter((w) => weekIn(w).length > 0);
export const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : null);
export function summary(rows: (BizWeek | undefined)[], won: number) {
  const sum = (k: 'revenue' | 'costs' | 'leads' | 'calls') => rows.reduce((s, r) => s + (r?.[k] ?? 0), 0);
  const revenue = sum('revenue'); const costs = sum('costs'); const leads = sum('leads'); const calls = sum('calls');
  return { revenue, costs, profit: revenue - costs, leads, calls, won, leadToCall: percent(calls, leads), callToWon: percent(won, calls) };
}

// ---- calculators ----------------------------------------------------------
/** (income wanted + costs + tax) ÷ billable hours. Tax is the share of earnings after costs, so income is what you keep. */
export function hourly(income: number, costs: number, taxPct: number, hoursPerWeek: number, weeksWorked: number) {
  const hours = hoursPerWeek * weeksWorked;
  if (hours <= 0 || taxPct < 0 || taxPct >= 100) return null;
  const tax = (income * taxPct) / (100 - taxPct);
  return { tax, hours, rate: Math.ceil((income + costs + tax) / hours) };
}
/** Units needed to cover fixed costs; null when each sale loses money or makes nothing. */
export function breakEven(fixed: number, price: number, unitCost: number) {
  const margin = price - unitCost;
  return margin > 0 ? { margin, units: Math.ceil(Math.max(0, fixed) / margin) } : null;
}
/** What a price change does to gross profit, and how far sales can move before you are no better off. */
export function priceChange(price: number, unitCost: number, units: number, pricePct: number, unitsPct: number) {
  const newPrice = price * (1 + pricePct / 100);
  const newUnits = Math.max(0, units * (1 + unitsPct / 100));
  const before = (price - unitCost) * units;
  const after = (newPrice - unitCost) * newUnits;
  const newMargin = newPrice - unitCost;
  const evenPct = newMargin > 0 && price - unitCost > 0 ? ((price - unitCost) / newMargin - 1) * 100 : null;
  return { newPrice, newUnits, before, after, change: after - before, evenPct };
}

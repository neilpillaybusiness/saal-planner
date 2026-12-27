import type { Area, Settings, Targets, Slot } from '@/store/schema';

export type Domain = 'goal' | 'fitness' | 'food' | 'sleep' | 'money' | 'business' | 'content';
export type Answers = Record<string, string | string[] | number | undefined>;

export interface Question {
  id: string; ask: string; help?: string;
  kind: 'one' | 'many' | 'num' | 'time';
  options?: { v: string; label: string; note?: string }[];
  unit?: string; min?: number; max?: number; step?: number; placeholder?: string;
  /** pre-filled when we already know it (settings, logs) */
  preset?: (ctx: Ctx) => string | string[] | number | undefined;
  /** only asked when this returns true; answers to hidden questions are ignored */
  when?: (a: Answers) => boolean;
  optional?: boolean;
}
export interface Ctx { settings: Settings; /** recent averages from their own logs, if there are at least 5 entries */ avg: { sleep?: number; water?: number; steps?: number; weight?: number; workoutsPerWeek?: number; spendPerMonth?: number; incomePerMonth?: number }; year: number }

/** Something the plan can put into the planner. The person ticks which ones they want. */
export type Add =
  | { kind: 'target'; key: keyof Targets; value: number; label: string }
  | { kind: 'habit'; name: string; tiny?: string; days?: number[]; per?: number; area: Area; slot?: Slot }
  | { kind: 'event'; title: string; /** 0–6 */ days: number[]; start: number; mins: number; cat: 'work' | 'family' | 'health' | 'friends' | 'me'; weeks?: number }
  | { kind: 'goal'; title: string; area: Area; why?: string; steps: string[]; metric?: { unit: string; from: number; to: number } }
  | { kind: 'task'; title: string; inDays: number; pri?: 1 | 2 | 3 }
  | { kind: 'budget'; cat: string; limit: number }
  | { kind: 'pot'; name: string; target: number; months?: number }
  | { kind: 'content'; title: string; channel: string; goal?: 'reach' | 'trust' | 'sell'; inDays?: number };

export interface Figure { label: string; value: string; /** the sum, in words and numbers: "10 × 72 + 6.25 × 175 − 5 × 34 + 5" */ how: string }
export interface Move { title: string; detail: string; /** the answer that led here: "Because you said mornings are impossible" */ because?: string; add?: Add }
export interface Option {
  id: string; name: string; /** one line: who this version suits */ fits: string;
  /** 0–100: how well it matches the answers. Options are returned best first. */
  score: number;
  summary: string; figures: Figure[]; moves: Move[];
  /** Week-by-week or stage-by-stage, optional */
  stages?: { when: string; what: string }[];
}
export interface PlanResult { options: Option[]; /** honest limits, safety notes, when to see a professional */ care: string[] }
export interface PlanDef { domain: Domain; name: string; promise: string; minutes: number; slot: Slot; questions: Question[]; build: (a: Answers, ctx: Ctx) => PlanResult }

export const str = (a: Answers, k: string, d = '') => (typeof a[k] === 'string' ? (a[k] as string) : d);
export const num = (a: Answers, k: string, d = 0) => (typeof a[k] === 'number' && Number.isFinite(a[k]) ? (a[k] as number) : d);
export const list = (a: Answers, k: string) => (Array.isArray(a[k]) ? (a[k] as string[]) : []);
/** Questions that apply, given the answers so far. */
export const visible = (qs: Question[], a: Answers) => qs.filter((q) => !q.when || q.when(a));

import type { ISO } from '@/lib/date';

export interface Base { id: string; /** last change, ms */ u: number; /** tombstone, kept so deletes sync */ del?: 1 }
/** Sticker colour slot 1–8. Never store a hex: the theme decides what slot 3 looks like. */
export type Slot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
export type Area = 'body' | 'mind' | 'work' | 'money' | 'love' | 'family' | 'fun' | 'growth';

export interface Repeat { freq: 'day' | 'week' | 'month' | 'year'; every: number; /** 0–6, weekly only */ days?: number[]; until?: ISO; /** skipped dates */ except?: ISO[] }
export interface Event extends Base { title: string; date: ISO; /** inclusive last day for multi-day events */ endDate?: ISO; /** minutes since midnight; absent = all day */ start?: number; end?: number; cat: string; repeat?: Repeat; note?: string; place?: string; /** id of the subscribed calendar it came from (read only) */ feed?: string }
export interface Cat extends Base { name: string; slot: Slot; order: number }
export interface Task extends Base { title: string; date?: ISO; done?: 1; doneAt?: number; /** 1 = must, 2 = should, 3 = could */ pri: 1 | 2 | 3; mins?: number; /** start time in minutes, when it has a place in the day */ at?: number; goalId?: string; order: number; note?: string }
export interface Habit extends Base { name: string; /** weekdays 0–6 it is due; empty = any day */ days: number[]; /** target per week when days is empty */ per?: number; area: Area; slot: Slot; /** the smallest version that still counts */ tiny?: string; order: number; archived?: 1; since: ISO }
/** id = `${habitId}:${date}` */
export interface Check extends Base { habitId: string; date: ISO; state: 'done' | 'tiny' | 'skip' }

/** One doc per day per kind, id = `${date}:${kind}` */
export interface LogKinds {
  water: { ml: number };
  /** minutes since midnight; bed may be later than wake (crosses midnight). Filed under the morning you woke up. */
  sleep: { bed: number; wake: number; quality?: 1 | 2 | 3 | 4 | 5; note?: string };
  mood: { mood: 1 | 2 | 3 | 4 | 5; energy?: 1 | 2 | 3 | 4 | 5; tags?: string[] };
  steps: { n: number };
  weight: { kg: number };
  read: { mins: number; pages?: number; bookId?: string };
  sit: { mins: number; kind?: string };
  focus: { mins: number; rounds: number };
  screen: { mins: number };
  caffeine: { cups: number; last?: number };
  journal: { morning?: Record<string, string>; evening?: Record<string, string>; free?: string; good?: string[]; photo?: never };
  /** "Make today lighter" was used */
  light: { on: 1; moved: string[] };
}
export type LogKind = keyof LogKinds;
export type Log<K extends LogKind = LogKind> = Base & { date: ISO; kind: K; v: LogKinds[K] };

export interface Meal extends Base { date: ISO; slot: 'breakfast' | 'lunch' | 'dinner' | 'snack'; name: string; kcal?: number; p?: number; at?: number }
export interface MealTemplate extends Base { name: string; slot: Meal['slot']; kcal?: number; p?: number }
/** One set. No weight means body weight. */
export interface WSet { ex: string; kg?: number; reps: number }
export interface Workout extends Base { /** what was lifted, when it was written down */ sets?: WSet[];  date: ISO; name: string; mins: number; kind: 'strength' | 'cardio' | 'mobility' | 'sport' | 'walk' | 'yoga'; effort?: 1 | 2 | 3 | 4 | 5; note?: string }
export interface Step { id: string; text: string; done?: 1; due?: ISO }
export interface Goal extends Base { title: string; area: Area; why?: string; year: number; /** when it was set, for the pace line */ since?: ISO; due?: ISO; steps: Step[]; /** optional number to move */ metric?: { unit: string; from: number; to: number; now: number }; done?: 1; order: number }
/** Life wheel reading, id = date */
export interface Wheel extends Base { date: ISO; scores: Record<Area, number> }
export interface MapLink { id: string; a: string; b: string; text?: string }
export interface MapNode { id: string; text: string; kids: MapNode[]; slot?: Slot; shut?: 1; done?: 1; /** one emoji */ icon?: string; note?: string; url?: string; /** the to-do or goal it became; ticking either ticks both */ task?: string; goal?: string; /** on the centre only: lines between ideas on different branches. Kept here so undo covers them */ links?: MapLink[] }
export interface MindMap extends Base { title: string; root: MapNode; /** both sides, one side, columns, or a plain list */ layout: 'radial' | 'tree' | 'columns' | 'list'; order: number }
export interface Note extends Base { title: string; body: string; pinned?: 1; made: number }
export interface Book extends Base { title: string; author?: string; status: 'want' | 'reading' | 'done' | 'left'; pages?: number; page?: number; rating?: number; note?: string; finished?: ISO; topic?: string }
export interface Pod extends Base { title: string; show?: string; url?: string; status: 'queue' | 'done'; note?: string; mins?: number; date?: ISO }
export interface Tx extends Base { date: ISO; amount: number; dir: 'in' | 'out'; cat: string; note?: string }
/** Repeating commitments: rent, subscriptions, EMIs, SIPs */
export interface Bill extends Base { name: string; amount: number; /** day of month */ day: number; every: 'month' | 'quarter' | 'year'; /** first month for quarter/year */ from: ISO; cat: string; paid?: Record<string, 1> }
export interface Budget extends Base { cat: string; limit: number }
export interface Pot extends Base { name: string; target: number; saved: number; due?: ISO; slot: Slot }
export interface Debt extends Base { name: string; balance: number; rate: number; min: number }
export interface Content extends Base { title: string; channel: string; stage: 'idea' | 'draft' | 'ready' | 'posted'; date?: ISO; hook?: string; body?: string; goal?: 'reach' | 'trust' | 'sell'; result?: string }
export interface Deal extends Base { name: string; stage: 'lead' | 'talking' | 'proposal' | 'won' | 'lost'; value?: number; next?: string; nextDate?: ISO; note?: string }
/** Weekly business numbers, id = Monday date */
export interface BizWeek extends Base { week: ISO; revenue?: number; costs?: number; leads?: number; calls?: number; note?: string }
/** Weekly review, id = week start */
export interface Review extends Base { week: ISO; wins?: string; stuck?: string; drop?: string; next: string[]; score?: number }
/** Saved questionnaire result, id = domain */
export interface SavedPlan extends Base { domain: string; answers: Record<string, unknown>; pick: number; /** when each version was put into the planner, by option id */ added?: Record<string, number>; made: number }
/** Period start dates. Never leaves the device: see LOCAL_ONLY. */
export interface Cycle extends Base { start: ISO; end?: ISO }
export interface Feed extends Base { name: string; url: string; cat: string; synced?: number }

export interface Targets { water: number; sleep: number; bed?: number; wake?: number; steps: number; workouts: number; read: number; sit: number; kcal?: number; protein?: number; screen?: number }
export interface Settings extends Base {
  name: string; /** what they call their planner */ title?: string; started: ISO; onboarded?: 1; /** answers from setup, so it can be run again */ setup?: Record<string, unknown>;
  /** 2 = saved with the current design */ look?: number; theme: string; mode: 'light' | 'dark' | 'auto'; custom?: { stock: string; accent: string };
  fontHead: string; fontBody: string; scale: number; corners: 'square' | 'soft' | 'round'; density: 'roomy' | 'tight';
  weekStart: 0 | 1 | 6; h24: boolean; units: 'metric' | 'imperial'; currency: string; motion: 'full' | 'calm';
  off: string[]; targets: Targets; cycle?: { on: boolean; length: number; period: number };
  /** holiday list shown in the calendar: IN, US, GB, CA, AU or '' for none */ holidays?: string; /** books to finish this year */ books?: number; /** usual income in a month, from setup or settings */ income?: number; /** one line per month, '01' to '12' */ months?: Record<string, string>;
  /** how backups happen, and when the last one was made on any device */ backup?: { how: 'auto' | 'remind' | 'off'; last?: number };
  today: string[]; focusArea?: Area; calView?: string;
}

export interface Cols {
  settings: Settings; events: Event; cats: Cat; tasks: Task; habits: Habit; checks: Check; logs: Log;
  meals: Meal; mealTemplates: MealTemplate; workouts: Workout; goals: Goal; wheels: Wheel; maps: MindMap; notes: Note;
  books: Book; pods: Pod; tx: Tx; bills: Bill; budgets: Budget; pots: Pot; debts: Debt; content: Content; deals: Deal;
  bizweeks: BizWeek; reviews: Review; plans: SavedPlan; cycles: Cycle; feeds: Feed;
}
export type Col = keyof Cols;
export const COLS: Col[] = ['settings', 'events', 'cats', 'tasks', 'habits', 'checks', 'logs', 'meals', 'mealTemplates', 'workouts', 'goals', 'wheels', 'maps', 'notes', 'books', 'pods', 'tx', 'bills', 'budgets', 'pots', 'debts', 'content', 'deals', 'bizweeks', 'reviews', 'plans', 'cycles', 'feeds'];
/** Collections that are never sent to a sync server. */
export const LOCAL_ONLY: ReadonlySet<Col> = new Set<Col>(['cycles']);

export const AREAS: { id: Area; name: string; slot: Slot }[] = [
  { id: 'body', name: 'Body', slot: 1 }, { id: 'mind', name: 'Mind', slot: 5 }, { id: 'work', name: 'Work', slot: 4 }, { id: 'money', name: 'Money', slot: 3 },
  { id: 'love', name: 'Love', slot: 7 }, { id: 'family', name: 'Family', slot: 2 }, { id: 'fun', name: 'Fun', slot: 8 }, { id: 'growth', name: 'Growth', slot: 6 },
];
export const areaOf = (id: Area) => AREAS.find((a) => a.id === id)!;

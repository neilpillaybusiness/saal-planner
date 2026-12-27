import { shuffled } from './food';
import { MOVES, moveOf, type Focus, type Gear, type Joint, type Level, type Move } from './moves';

export interface Options { minutes: number; focus: Focus; gear: Gear; level: Level; protect: Joint[]; seed: number }
export interface Item { id: string; sets: number; /** repetitions per set, per side when the move is one-sided */ reps?: number; secs?: number; rest: number; block: 'warm' | 'main' | 'cool' }
export interface Plan { name: string; kind: 'strength' | 'cardio' | 'mobility'; items: Item[]; secs: number; left: { id: string; joint: Joint }[] }

export const READY = 6;
const sides = (mv: Move) => (mv.each ? 2 : 1);
export const setSecs = (i: Item) => (i.reps ? i.reps * moveOf(i.id).pace : i.secs!) * sides(moveOf(i.id));
export const itemSecs = (i: Item) => i.sets * setSecs(i) + i.sets * i.rest + READY;

function dose(mv: Move, level: Level, block: Item['block']): Item {
  const base = { id: mv.id, sets: 1, block, rest: block !== 'main' ? 5 : ([30, 25, 20] as const)[level - 1] };
  if (mv.kind === 'reps') {
    const reps = mv.pace >= 5 ? ([4, 5, 6] as const)[level - 1] : ([8, 10, 12] as const)[level - 1];
    return { ...base, reps: block === 'main' ? (mv.each ? reps - 2 : reps) : Math.max(4, reps - 4) };
  }
  const secs = ([20, 30, 40] as const)[level - 1];
  return { ...base, secs: block === 'main' ? (mv.each ? secs - 5 : secs) : mv.each ? 20 : 30 };
}

/** Moves that fit the gear and level, with the ones dropped for a sore joint listed separately. */
export function eligible(o: Pick<Options, 'focus' | 'gear' | 'level' | 'protect'>) {
  const fits = MOVES.filter((mv) => mv.focus.includes(o.focus) && (!mv.weighted || o.gear !== 'none') && mv.level <= Math.max(o.level, o.focus === 'cardio' ? 2 : 1));
  const sore = (mv: Move) => mv.stress.find((j) => o.protect.includes(j));
  return { ok: fits.filter((mv) => !sore(mv)), left: fits.filter(sore).map((mv) => ({ id: mv.id, joint: sore(mv)! })) };
}

const NAMES: Record<Focus, string> = { full: 'Full body', legs: 'Legs', push: 'Arms, chest and back', core: 'Core', gentle: 'Gentle mobility', cardio: 'Cardio' };
const WARM = ['catcow', 'calf', 'bridge', 'hinge', 'deadbug'];
const COOL = ['child', 'fold', 'hipflexor'];

export function build(o: Options): Plan {
  const budget = o.minutes * 60;
  const { ok, left } = eligible(o);
  const safe = (mv: Move) => !mv.stress.some((j) => o.protect.includes(j));
  // If sore joints leave too little to work with, fill from the gentle moves, never from unsafe ones.
  const spare = MOVES.filter((mv) => mv.focus.includes('gentle') && safe(mv) && !ok.includes(mv));
  let cands = shuffled(ok, o.seed + 1);
  if (cands.length < 3) cands = [...cands, ...shuffled(spare, o.seed + 2)];
  if (o.gear !== 'none') cands = [...cands.filter((c) => c.weighted).slice(0, 2), ...cands.filter((c) => !c.weighted), ...cands.filter((c) => c.weighted).slice(2)];

  const used = new Set<string>();
  const pick = (ids: string[], n: number, block: Item['block']) => shuffled(ids.map(moveOf).filter(safe), o.seed + (block === 'warm' ? 3 : 4)).filter((mv) => !used.has(mv.id)).slice(0, n).map((mv) => { used.add(mv.id); return dose(mv, o.level, block); });
  const extras = o.focus !== 'gentle' && o.minutes >= 10 ? (o.minutes >= 25 ? 2 : 1) : 0;
  const warm = pick(WARM, extras, 'warm'); const cool = pick(COOL, extras, 'cool');
  const spent = () => [...warm, ...main, ...cool].reduce((a, i) => a + itemSecs(i), 0);

  const main: Item[] = [];
  const want = Math.min(cands.filter((c) => !used.has(c.id)).length, Math.max(2, Math.min(7, Math.round(budget / 160) + 1)));
  const queue = cands.filter((c) => !used.has(c.id));
  const tryAdd = () => { const mv = queue.shift(); if (!mv) return false; const item = dose(mv, o.level, 'main'); if (spent() + itemSecs(item) <= budget) main.push(item); return true; };
  while (main.length < want && tryAdd());
  // Add rounds evenly until the time is used, then more moves if there is still room.
  for (let cap = 3; cap <= 12; cap++) {
    let grew = true;
    while (grew) {
      grew = false;
      for (const i of main) if (i.sets < cap && spent() + setSecs(i) + i.rest <= budget) { i.sets++; grew = true; }
    }
    while (spent() < budget * 0.85 && tryAdd());
    if (spent() >= budget * 0.85) break;
  }
  const items = [...warm, ...main, ...cool];
  return { name: `${NAMES[o.focus]}, ${o.minutes} minutes`, kind: o.focus === 'gentle' ? 'mobility' : o.focus === 'cardio' ? 'cardio' : 'strength', items, secs: spent(), left };
}

/** Another move for the same job that leaves sore joints alone. */
export function swapFor(plan: Plan, index: number, o: Options): Item | undefined {
  const item = plan.items[index]; const inPlan = new Set(plan.items.map((i) => i.id));
  const free = (list: Move[]) => list.filter((mv) => !inPlan.has(mv.id));
  const gentle = MOVES.filter((mv) => mv.focus.includes('gentle') && !mv.stress.some((j) => o.protect.includes(j)));
  // Same job first; if every such move is already in the plan, a gentle one that is still safe.
  const same = item.block === 'main' ? free(eligible(o).ok) : [];
  const next = shuffled(same.length ? same : free(gentle), o.seed + index + 9)[0];
  return next && { ...dose(next, o.level, item.block), sets: item.sets };
}

export type Step =
  | { type: 'ready' | 'rest'; secs: number; next: string; item: number }
  | { type: 'work'; id: string; secs: number; reps?: number; set: number; sets: number; mirror: boolean; side?: 'first side' | 'other side'; item: number };

/** The plan as a flat timeline for the follow-along player. One-sided moves become two steps. */
export function timeline(items: Item[]): Step[] {
  const out: Step[] = [];
  items.forEach((i, n) => {
    const mv = moveOf(i.id);
    out.push({ type: 'ready', secs: READY, next: i.id, item: n });
    for (let s = 1; s <= i.sets; s++) {
      for (let k = 0; k < sides(mv); k++) out.push({ type: 'work', id: i.id, secs: i.reps ? i.reps * mv.pace : i.secs!, reps: i.reps, set: s, sets: i.sets, mirror: k === 1, side: mv.each ? (k ? 'other side' : 'first side') : undefined, item: n });
      const last = s === i.sets;
      if (!(last && n === items.length - 1)) out.push({ type: 'rest', secs: i.rest, next: last ? items[n + 1].id : i.id, item: n });
    }
  });
  return out;
}

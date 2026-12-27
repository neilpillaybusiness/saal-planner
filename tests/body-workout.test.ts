import { describe, expect, it } from 'vitest';
import { MOVES, moveOf, type Focus, type Gear, type Joint, type Level } from '../src/features/body/moves';
import { build, swapFor, timeline, type Options } from '../src/features/body/workout';

const base: Options = { minutes: 15, focus: 'full', gear: 'none', level: 1, protect: [], seed: 1 };
const all: Options[] = [];
for (const minutes of [5, 10, 15, 20, 30, 45]) for (const focus of ['full', 'legs', 'push', 'core', 'gentle', 'cardio'] as Focus[])
  for (const gear of ['none', 'dumbbells', 'band'] as Gear[]) for (const level of [1, 2, 3] as Level[])
    for (const protect of [[], ['knees'], ['wrists'], ['back'], ['knees', 'wrists', 'back']] as Joint[][]) all.push({ minutes, focus, gear, level, protect, seed: 7 });

describe('workout builder', () => {
  it('never loads a protected joint, never uses gear you lack, and fits the time', () => {
    for (const o of all) {
      const plan = build(o); const label = JSON.stringify(o);
      expect(plan.items.length, label).toBeGreaterThan(0);
      for (const i of plan.items) {
        expect(moveOf(i.id).stress.some((j) => o.protect.includes(j)), label + i.id).toBe(false);
        if (o.gear === 'none') expect(moveOf(i.id).weighted, label + i.id).toBeFalsy();
      }
      expect(plan.secs, label).toBeLessThanOrEqual(o.minutes * 60);
    }
  });
  it('uses most of the time asked for when nothing is ruled out', () => {
    for (const o of all.filter((x) => !x.protect.length)) expect(build(o).secs, JSON.stringify(o)).toBeGreaterThanOrEqual(o.minutes * 60 * 0.75);
  });
  it('is repeatable for a seed and gives alternatives for another', () => {
    expect(build(base)).toEqual(build(base));
    const names = new Set([1, 2, 3, 4, 5].map((seed) => build({ ...base, seed }).items.map((i) => i.id).join()));
    expect(names.size).toBeGreaterThan(2);
  });
  it('swaps in a move not already listed that spares the joint', () => {
    const o = { ...base, protect: ['knees'] as Joint[] }; const plan = build(o);
    const next = swapFor(plan, 1, o);
    expect(next).toBeDefined();
    expect(plan.items.map((i) => i.id)).not.toContain(next!.id);
    expect(moveOf(next!.id).stress).not.toContain('knees');
  });
  it('lays out a timeline with both sides of one-sided moves and no trailing rest', () => {
    const steps = timeline([{ id: 'sideplank', sets: 2, secs: 20, rest: 10, block: 'main' }]);
    expect(steps.filter((s) => s.type === 'work')).toHaveLength(4);
    expect(steps.at(-1)!.type).toBe('work');
  });
  it('has at least 22 moves with two cues and both variations', () => {
    expect(MOVES.length).toBeGreaterThanOrEqual(22);
    for (const m of MOVES) { expect(m.cues).toHaveLength(2); expect(m.easier && m.harder).toBeTruthy(); }
  });
});

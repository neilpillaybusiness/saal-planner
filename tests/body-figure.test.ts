import { describe, expect, it } from 'vitest';
import { dist, frameAt, LEN, mix, roots, shapes, skeleton, solve2, step } from '../src/features/body/figure-math';
import { MOVES } from '../src/features/body/moves';
import { POSES } from '../src/features/body/poses';

describe('figure', () => {
  it('solves a two-bone limb to its target', () => {
    const [a, b] = solve2([0, -90], [2, -5], 44, 42, 1);
    expect(dist(step(step([0, -90], a, 44), b, 42), [2, -5])).toBeLessThan(0.01);
  });
  it('has a pose for every move', () => expect(Object.keys(POSES).sort()).toEqual(MOVES.map((m) => m.id).sort()));
  it('can reach every planted hand and foot, so nothing floats', () => {
    for (const [id, a] of Object.entries(POSES)) a.keys.forEach((p, n) => {
      const r = roots(p, a.view);
      const limbs = [[p.nl, r.nearHip, LEN.thigh + LEN.shin], [p.fl, r.farHip, LEN.thigh + LEN.shin], [p.na, r.nearSh, LEN.upper + LEN.fore], [p.fa, r.farSh, LEN.upper + LEN.fore]] as const;
      for (const [l, root, reach] of limbs) if (l.length === 3) expect(dist(root, [l[0], l[1]]) - reach, `${id} key ${n}`).toBeLessThan(4);
    });
  });
  it('keeps joints above the floor through every frame', () => {
    for (const [id, a] of Object.entries(POSES)) for (let i = 0; i < 40; i++) {
      const k = skeleton(frameAt(a.keys, i / 40, a.view), a.view);
      for (const q of [k.hip, k.chest, k.head, ...Object.values(k.near), ...Object.values(k.far)]) expect(q[1], `${id} at ${i / 40}`).toBeLessThanOrEqual(2);
    }
  });
  it('keeps a planted foot still while moving between two positions', () => {
    const { keys, view } = POSES.squat;
    for (const t of [0.25, 0.5, 0.75]) expect(dist(skeleton(mix(keys[0], keys[1], t, view), view).near.ankle, [2, -5])).toBeLessThan(0.5);
  });
  it('produces drawable paths', () => {
    for (const a of Object.values(POSES)) for (const s of shapes(a.keys[0], a.view, 'dumbbell')) expect(s.d).not.toMatch(/NaN/);
  });
});

/**
 * The figure is a jointed body solved with forward kinematics. Screen coordinates: y grows downwards, the floor is y = 0.
 * Angles are absolute, in degrees: 0 points right (the way a side-on figure faces), 90 down, -90 up.
 * A limb is either two angles, or [x, y, bend] saying where its end must be (a planted foot or hand); the angles are then solved for.
 */
export type Pt = [number, number];
export type Limb = [number, number] | [number, number, 1 | -1];
export interface Pose { hip: Pt; torso: number; head?: number; /** spine bend, positive rounds the back */ curve?: number; nl: Limb; fl: Limb; na: Limb; fa: Limb; nf?: number; ff?: number }
export type View = 'side' | 'front';

export const LEN = { thigh: 44, shin: 42, foot: 16, torso: 52, neck: 17, upper: 30, fore: 27, hand: 7 };
const rad = (a: number) => (a * Math.PI) / 180;
export const step = (p: Pt, deg: number, len: number): Pt => [p[0] + Math.cos(rad(deg)) * len, p[1] + Math.sin(rad(deg)) * len];
export const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** Two-bone solve. bend +1 puts a knee forward, -1 puts an elbow back. */
export function solve2(root: Pt, to: Pt, l1: number, l2: number, bend: 1 | -1): [number, number] {
  const d = Math.min(l1 + l2 - 0.01, Math.max(Math.abs(l1 - l2) + 0.01, dist(root, to)));
  const base = Math.atan2(to[1] - root[1], to[0] - root[0]);
  const a1 = ((base - bend * Math.acos((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))) * 180) / Math.PI;
  const mid = step(root, a1, l1);
  return [a1, (Math.atan2(to[1] - mid[1], to[0] - mid[0]) * 180) / Math.PI];
}

export interface Side { hip: Pt; knee: Pt; ankle: Pt; toe: Pt; shoulder: Pt; elbow: Pt; wrist: Pt; hand: Pt }
export interface Body { hip: Pt; mid: Pt; chest: Pt; head: Pt; near: Side; far: Side }

export function roots(p: Pose, view: View) {
  const chest = step(p.hip, p.torso, LEN.torso);
  const off = (c: Pt, k: number, half: number): Pt => (view === 'front' ? step(c, p.torso + 90, half * k) : k < 0 ? [c[0] - 3, c[1] - 1.5] : c);
  return { chest, nearHip: off(p.hip, 1, 9), farHip: off(p.hip, -1, 9), nearSh: off(chest, 1, 16), farSh: off(chest, -1, 16) };
}

const angles = (l: Limb, root: Pt, a: number, b: number): [number, number] => (l.length === 3 ? solve2(root, [l[0], l[1]], a, b, l[2]) : l);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Planted ends stay planted: if both keys give a target, the target is interpolated and solved; otherwise the angles are. */
function mixLimb(a: Limb, b: Limb, t: number, ra: Pt, rb: Pt, l1: number, l2: number): Limb {
  if (a.length === 3 && b.length === 3) return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), a[2]];
  const x = angles(a, ra, l1, l2); const y = angles(b, rb, l1, l2);
  const same = a.length === b.length;
  return [lerp(x[0], same ? y[0] : near(y[0], x[0]), t), lerp(x[1], same ? y[1] : near(y[1], x[1]), t)];
}
/** The equivalent of angle a closest to ref, so a solved limb never spins the long way round. */
const near = (a: number, ref: number) => a + Math.round((ref - a) / 360) * 360;

export function mix(a: Pose, b: Pose, t: number, view: View): Pose {
  const hip: Pt = [lerp(a.hip[0], b.hip[0], t), lerp(a.hip[1], b.hip[1], t)];
  const torso = lerp(a.torso, b.torso, t);
  const out = { hip, torso, head: lerp(a.head ?? a.torso, b.head ?? b.torso, t), curve: lerp(a.curve ?? 0, b.curve ?? 0, t), nf: lerp(a.nf ?? 0, b.nf ?? 0, t), ff: lerp(a.ff ?? 0, b.ff ?? 0, t) } as Pose;
  const A = roots(a, view); const B = roots(b, view);
  out.nl = mixLimb(a.nl, b.nl, t, A.nearHip, B.nearHip, LEN.thigh, LEN.shin);
  out.fl = mixLimb(a.fl, b.fl, t, A.farHip, B.farHip, LEN.thigh, LEN.shin);
  out.na = mixLimb(a.na, b.na, t, A.nearSh, B.nearSh, LEN.upper, LEN.fore);
  out.fa = mixLimb(a.fa, b.fa, t, A.farSh, B.farSh, LEN.upper, LEN.fore);
  return out;
}

export function skeleton(p: Pose, view: View): Body {
  const R = roots(p, view);
  const side = (hip: Pt, sh: Pt, leg: Limb, arm: Limb, foot: number): Side => {
    const [t, s] = angles(leg, hip, LEN.thigh, LEN.shin); const [u, f] = angles(arm, sh, LEN.upper, LEN.fore);
    const knee = step(hip, t, LEN.thigh); const ankle = step(knee, s, LEN.shin); const elbow = step(sh, u, LEN.upper); const wrist = step(elbow, f, LEN.fore);
    return { hip, knee, ankle, toe: step(ankle, foot, view === 'front' ? 7 : LEN.foot), shoulder: sh, elbow, wrist, hand: step(wrist, f, LEN.hand) };
  };
  const straight = step(p.hip, p.torso, LEN.torso / 2);
  return {
    hip: p.hip, chest: R.chest, mid: step(straight, p.torso - 90, (p.curve ?? 0) * 1.6), head: step(R.chest, p.head ?? p.torso, LEN.neck),
    near: side(R.nearHip, R.nearSh, p.nl, p.na, p.nf ?? (view === 'front' ? 60 : 0)),
    far: side(R.farHip, R.farSh, p.fl, p.fa, p.ff ?? (view === 'front' ? 120 : 0)),
  };
}

/** How playback moves through keyframes: `u` is 0 to 1 across one repetition. */
export function frameAt(keys: Pose[], u: number, view: View): Pose {
  const n = keys.length; const x = (((u % 1) + 1) % 1) * n; const i = Math.floor(x) % n; const t = x - Math.floor(x);
  return mix(keys[i], keys[(i + 1) % n], t * t * (3 - 2 * t), view);
}

/** A tapered limb: two round ends of different radius joined by their common tangents. */
export function capsule(a: Pt, r1: number, b: Pt, r2: number): string {
  const d = dist(a, b) || 0.001; const base = Math.atan2(b[1] - a[1], b[0] - a[0]);
  const off = Math.acos(Math.max(-1, Math.min(1, (r1 - r2) / d)));
  const at = (c: Pt, r: number, ang: number) => `${(c[0] + Math.cos(ang) * r).toFixed(2)} ${(c[1] + Math.sin(ang) * r).toFixed(2)}`;
  const big = off > Math.PI / 2 ? [0, 1] : [1, 0];
  return `M${at(a, r1, base + off)}A${r1} ${r1} 0 ${big[0]} 1 ${at(a, r1, base - off)}L${at(b, r2, base - off)}A${r2} ${r2} 0 ${big[1]} 1 ${at(b, r2, base + off)}Z`;
}
const circle = (c: Pt, r: number) => `M${c[0] - r} ${c[1]}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;

export interface Shape { d: string; c: 'skin' | 'top' | 'low' | 'shoe' | 'hair' | 'kit' | 'band'; far?: boolean }
export type Held = 'dumbbell' | 'band' | undefined;

export function shapes(p: Pose, view: View, held?: Held): Shape[] {
  const k = skeleton(p, view); const out: Shape[] = [];
  const add = (c: Shape['c'], d: string, far = false) => out.push({ c, d, far: far && view === 'side' });
  const leg = (s: Side, far: boolean) => {
    add('low', capsule(s.hip, 9.5, s.knee, 6.2), far); add('low', capsule(s.knee, 6.4, s.ankle, 3.8), far);
    add('shoe', capsule(s.ankle, 4.8, s.toe, 3.2), far);
  };
  const arm = (s: Side, far: boolean) => {
    add('skin', capsule(s.shoulder, 6, s.elbow, 4.3), far); add('skin', capsule(s.elbow, 4.5, s.wrist, 2.9), far);
    add('top', capsule(s.shoulder, 6.8, [s.shoulder[0] + (s.elbow[0] - s.shoulder[0]) * 0.5, s.shoulder[1] + (s.elbow[1] - s.shoulder[1]) * 0.5], 5.6), far);
    add('skin', capsule(s.wrist, 3.1, s.hand, 3.6), far);
    if (held === 'dumbbell') { const h = s.hand; add('kit', capsule([h[0] - 8, h[1]], 2, [h[0] + 8, h[1]], 2), far); add('kit', capsule([h[0] - 8, h[1] - 4], 3, [h[0] - 8, h[1] + 4], 3), far); add('kit', capsule([h[0] + 8, h[1] - 4], 3, [h[0] + 8, h[1] + 4], 3), far); }
  };
  const torso = () => {
    const wide = view === 'front' ? [13, 10.5, 12, 16.5, 15] : [10.5, 8.5, 9.5, 12, 8];
    const pt = (t: number): Pt => { const u = 1 - t; const cx = 2 * k.mid[0] - (k.hip[0] + k.chest[0]) / 2; const cy = 2 * k.mid[1] - (k.hip[1] + k.chest[1]) / 2; return [u * u * k.hip[0] + 2 * u * t * cx + t * t * k.chest[0], u * u * k.hip[1] + 2 * u * t * cy + t * t * k.chest[1]]; };
    const outline = (from: number, to: number, c: Shape['c']) => {
      const L: string[] = []; const R: string[] = [];
      for (let i = 0; i <= 8; i++) {
        const t = from + ((to - from) * i) / 8; const a = pt(Math.max(0, t - 0.02)); const b = pt(Math.min(1, t + 0.02)); const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
        const x = t * (wide.length - 1); const j = Math.min(wide.length - 2, Math.floor(x)); const w = wide[j] + (wide[j + 1] - wide[j]) * (x - j); const q = pt(t);
        L.push(`${(q[0] - Math.sin(ang) * w).toFixed(2)} ${(q[1] + Math.cos(ang) * w).toFixed(2)}`); R.unshift(`${(q[0] + Math.sin(ang) * w).toFixed(2)} ${(q[1] - Math.cos(ang) * w).toFixed(2)}`);
      }
      add(c, `M${L.join('L')}L${R.join('L')}Z`);
    };
    add('low', circle(k.hip, view === 'front' ? 12.5 : 10.5)); outline(0, 1, 'top'); outline(0, 0.24, 'low');
    if (view === 'front') add('top', capsule(k.near.shoulder, 7, k.far.shoulder, 7)); else add('top', circle(pt(0.94), 9));
  };
  const head = () => {
    const h = p.head ?? p.torso; const top = step(k.head, h, 3);
    add('skin', capsule(k.chest, 5.4, k.head, 4.6));
    add('hair', circle(view === 'front' ? top : step(top, h - 90, 3), 10.6));
    add('skin', circle(view === 'front' ? step(k.head, h + 180, 1.5) : step(k.head, h + 90, 2), view === 'front' ? 9.6 : 9.4));
    if (view === 'side') add('skin', circle(step(k.head, h + 90, 11), 2));
  };
  if (held === 'band') for (const s of [k.far, k.near]) add('band', capsule(s.hand, 1.4, s.ankle, 1.4), s === k.far);
  if (view === 'side') { arm(k.far, true); leg(k.far, true); torso(); head(); leg(k.near, false); arm(k.near, false); }
  else { leg(k.far, false); leg(k.near, false); torso(); head(); arm(k.far, false); arm(k.near, false); }
  return out;
}

/** Box around every joint of every keyframe, so the camera never moves during a set. */
export function bounds(keys: Pose[], view: View) {
  let x1 = Infinity; let x2 = -Infinity; let y1 = Infinity;
  for (const p of keys) {
    const k = skeleton(p, view);
    for (const q of [k.hip, k.chest, ...Object.values(k.near), ...Object.values(k.far)] as Pt[]) { x1 = Math.min(x1, q[0] - 10); x2 = Math.max(x2, q[0] + 10); y1 = Math.min(y1, q[1] - 10); }
    x1 = Math.min(x1, k.head[0] - 15); x2 = Math.max(x2, k.head[0] + 15); y1 = Math.min(y1, k.head[1] - 15);
  }
  return { x1, x2, y1 };
}

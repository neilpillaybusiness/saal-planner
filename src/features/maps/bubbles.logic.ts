/** Geometry for the bubble view, in units where the stage is 100 wide before stretching. */
export interface Point { x: number; y: number }
export interface Bubble extends Point { /** outward direction from the centre, radians */ angle: number }
export interface Ring { w: number; h: number; core: number; r: number; centre: Point; bubbles: Bubble[] }

/** How far a bubble's outer edge sits from the centre; the rest of the 50 is for the satellite dots. */
const REACH = 45.5;
export const DOT_GAP = 2.8;

/** First-level branches on a ring around the centre. `sx` and `sy` (1 or more) stretch the ring to suit a wide or tall screen. */
export function ring(n: number, sx = 1, sy = 1): Ring {
  const half = n > 1 ? Math.sin(Math.PI / n) : 1;
  const r = Math.min(13, (REACH * half - 1) / (1 + half));
  const orbit = REACH - r;
  const centre = { x: 50 * sx, y: 50 * sy };
  const from = n === 2 && sx >= sy ? 0 : -Math.PI / 2;
  const bubbles = Array.from({ length: n }, (_, i) => {
    const angle = from + (i * 2 * Math.PI) / n;
    return { angle, x: centre.x + Math.cos(angle) * orbit * sx, y: centre.y + Math.sin(angle) * orbit * sy };
  });
  return { w: 100 * sx, h: 100 * sy, core: Math.min(13.5, orbit - r - 6), r, centre, bubbles };
}

/** Small dots on the outer side of a bubble, one per branch under it, up to seven. */
export function satellites(b: Bubble, r: number, count: number): Point[] {
  const n = Math.min(7, count); const d = r + DOT_GAP; const step = 3.8 / d;
  return Array.from({ length: n }, (_, i) => { const a = b.angle + (i - (n - 1) / 2) * step; return { x: b.x + Math.cos(a) * d, y: b.y + Math.sin(a) * d }; });
}

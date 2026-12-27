/** A soft synthesised bell. The audio context must be opened from a tap, so call unlock() there. */
let ctx: AudioContext | null = null;
export function unlock() {
  if (typeof AudioContext === 'undefined') return;
  ctx ??= new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
}
export function ring(volume: number) {
  if (!ctx || volume <= 0) return;
  const t = ctx.currentTime;
  for (const [freq, level, len] of [[523.25, 1, 2.6], [1046.5, 0.3, 1.6], [1567.98, 0.12, 0.9]]) {
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25 * level * volume, t + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + len);
  }
}
export interface BellPref { on: boolean; vol: number }
export function loadBell(): BellPref {
  try { const b = JSON.parse(localStorage.getItem('saal.bell') ?? '') as BellPref; if (typeof b.vol === 'number') return b; } catch { /* first visit */ }
  return { on: true, vol: 0.5 };
}
export const saveBell = (b: BellPref) => { try { localStorage.setItem('saal.bell', JSON.stringify(b)); } catch { /* private window */ } };

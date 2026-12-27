/** Pure sleep maths. Times are minutes since midnight; a night is filed under the morning you wake up. */
export const DAY = 1440;
/** The strip runs from 6pm to noon. */
export const AXIS_START = 18 * 60;
export const AXIS_SPAN = 18 * 60;

export const wrap = (m: number) => ((m % DAY) + DAY) % DAY;
export const snap = (m: number, step = 5) => wrap(Math.round(m / step) * step);
export const slept = (bed: number, wake: number) => wrap(wake - bed);

/** Position on the strip in minutes from 6pm. Afternoon times clamp to the nearer end. */
export function onAxis(min: number): number {
  const o = wrap(min - AXIS_START);
  if (o <= AXIS_SPAN) return o;
  return o - AXIS_SPAN < (DAY - AXIS_SPAN) / 2 ? AXIS_SPAN : 0;
}
export const fromAxis = (o: number) => wrap(AXIS_START + Math.min(AXIS_SPAN, Math.max(0, o)));
/** Start and end of a night on the strip, in minutes from 6pm. */
export function span(bed: number, wake: number): [number, number] {
  const a = onAxis(bed);
  return [a, Math.min(AXIS_SPAN, a + slept(bed, wake))];
}

/** Move a whole night, keeping its length and keeping it on the strip. */
export function shiftNight(bed: number, wake: number, delta: number): { bed: number; wake: number } {
  const len = slept(bed, wake); const a = onAxis(bed);
  const na = Math.min(Math.max(0, AXIS_SPAN - len), Math.max(0, a + delta));
  const nb = snap(fromAxis(na));
  return { bed: nb, wake: wrap(nb + len) };
}

export interface Night { bed: number; wake: number }
export const average = (ns: number[]) => (ns.length ? ns.reduce((a, b) => a + b, 0) / ns.length : 0);
export const avgSleep = (nights: Night[]) => average(nights.map((n) => slept(n.bed, n.wake)));

/** Mean time of day on the clock face, so 11:50pm and 12:10am average to midnight, not noon. */
export function meanTime(times: number[]): number {
  let x = 0; let y = 0;
  for (const t of times) { const a = (t / DAY) * 2 * Math.PI; x += Math.cos(a); y += Math.sin(a); }
  return wrap(Math.round((Math.atan2(y, x) / (2 * Math.PI)) * DAY));
}
/** Standard deviation of clock times in minutes, measuring each one the short way round from the mean. */
export function timeSpread(times: number[]): number {
  if (times.length < 2) return 0;
  const m = meanTime(times);
  const dev = times.map((t) => wrap(t - m + DAY / 2) - DAY / 2);
  const mu = average(dev);
  return Math.round(Math.sqrt(average(dev.map((d) => (d - mu) ** 2))));
}

/** Minutes short of target over the logged nights given. Negative means over. Unlogged nights are not counted. */
export function debt(nights: (Night | undefined)[], targetHours: number): { mins: number; logged: number } {
  const real = nights.filter((n): n is Night => !!n);
  return { mins: real.reduce((sum, n) => sum + targetHours * 60 - slept(n.bed, n.wake), 0), logged: real.length };
}

/** One plain word for a night against the target: within 10 minutes is on it, within an hour is close. */
export function verdict(mins: number, targetHours: number): 'On target' | 'Almost' | 'Short' {
  const under = targetHours * 60 - mins;
  return under <= 10 ? 'On target' : under <= 60 ? 'Almost' : 'Short';
}

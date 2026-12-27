export type RGB = [number, number, number];
export const rgb = (hex: string): RGB => { const h = hex.replace('#', ''); return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB; };
export const hex = (c: RGB) => '#' + c.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('');
/** t = 0 gives a, t = 1 gives b */
export const mix = (a: string, b: string, t: number) => { const x = rgb(a); const y = rgb(b); return hex(x.map((v, i) => v + (y[i] - v) * t) as RGB); };
export const lum = (h: string) => { const [r, g, b] = rgb(h).map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const contrast = (a: string, b: string) => { const x = lum(a); const y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** Nudges a colour towards `toward` until it reads at `min` against `bg`. */
export function readable(c: string, bg: string, toward: string, min = 4.5): string {
  for (let t = 0; t <= 1; t += 0.05) { const m = mix(c, toward, t); if (contrast(m, bg) >= min) return m; }
  return toward;
}
/** The better of two inks to print on a colour. */
export const inkOn = (bg: string, dark: string, light: string) => (contrast(bg, dark) >= contrast(bg, light) ? dark : light);

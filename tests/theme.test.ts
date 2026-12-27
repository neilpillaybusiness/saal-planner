import { describe, expect, it } from 'vitest';
import { contrast } from '@/theme/color';
import { cssVars, THEMES } from '@/theme/themes';
const check = (name: string, glow: string, tint: number, dark: boolean) => it(`${name} ${dark ? 'dark' : 'light'} is readable everywhere`, () => {
  const v = cssVars({ glow, tint }, dark); const c = (a: string, b: string) => contrast(v[a], v[b]);
  for (const bg of ['--page', '--card', '--card-hi', '--inner']) { expect(c('--ink', bg), `ink on ${bg}`).toBeGreaterThanOrEqual(7); expect(c('--quiet', bg), `quiet on ${bg}`).toBeGreaterThanOrEqual(4.5); expect(c('--accent', bg), `accent on ${bg}`).toBeGreaterThanOrEqual(4.5); }
  expect(c('--on-fill', '--fill')).toBeGreaterThanOrEqual(4.5); expect(c('--on-accent', '--accent')).toBeGreaterThanOrEqual(4.5); expect(c('--on-ink', '--ink')).toBeGreaterThanOrEqual(7); expect(c('--fill', '--card'), 'fill is visible').toBeGreaterThanOrEqual(2.3);
  for (let i = 1; i <= 8; i++) { expect(c(`--on-s${i}`, `--s${i}`), `on colour ${i}`).toBeGreaterThanOrEqual(4.5); expect(c('--ink', `--t${i}`), `ink on tint ${i}`).toBeGreaterThanOrEqual(4.5); }
});
describe('looks', () => { for (const t of THEMES) for (const d of [true, false]) check(t.name, t.glow, t.tint ?? 0.05, d); });
describe('any colour somebody picks', () => { for (const g of ['#000000', '#ffffff', '#808080', '#ffff00', '#0000ff', '#00ff00', '#123456', '#ff00ff']) for (const d of [true, false]) check(g, g, 0.09, d); });

import type { Settings } from '@/store/schema';
import { contrast, inkOn, lum, mix, readable } from './color';

/** One light source per look. Everything else (cards, edges, quiet text, series tints) is worked out from it. */
export interface Theme { id: string; name: string; glow: string; /** how much of the glow the dark base carries, 0–1 */ tint?: number }
export const THEMES: Theme[] = [
  { id: 'ember', name: 'Orange', glow: '#F2632B' }, { id: 'cobalt', name: 'Blue', glow: '#5E8BEB', tint: 0.1 }, { id: 'pine', name: 'Green', glow: '#4BC488', tint: 0.09 }, { id: 'orchid', name: 'Violet', glow: '#A47BEA', tint: 0.1 },
  { id: 'blush', name: 'Pink', glow: '#EC6A9C', tint: 0.09 }, { id: 'sand', name: 'Sand', glow: '#E2C9A8', tint: 0.08 }, { id: 'marigold', name: 'Yellow', glow: '#EBB030', tint: 0.06 }, { id: 'lagoon', name: 'Teal', glow: '#3DB9C4', tint: 0.09 },
  { id: 'cherry', name: 'Red', glow: '#E8545B', tint: 0.07 }, { id: 'chalk', name: 'No colour', glow: '#F2F2F0', tint: 0 },
];
/** Calendar and category colours: slot 1 follows the look, the rest stay put. */
const SLOTS = ['', '#DDAE4B', '#54B98A', '#6D9BE3', '#4DB3BD', '#A08FE0', '#DE7FA6', '#DE9560'];

export interface Paper { glow: string; tint: number }
export const paperFor = (s: Pick<Settings, 'theme' | 'custom'>): Paper => (s.theme === 'custom' && s.custom ? { glow: s.custom.accent, tint: 0.09 } : (({ glow, tint = 0.05 }) => ({ glow, tint }))(THEMES.find((t) => t.id === s.theme) ?? THEMES[0]));

/** Every colour in the app. Text is nudged until it passes contrast on the lightest surface it can sit on. */
export function cssVars(p: Paper, dark: boolean): Record<string, string> {
  // Dark is a warm charcoal, not black. Light is plain paper white: the colour lives in the things, not the background.
  const base = mix(dark ? '#0D0C0C' : '#F3F3F1', p.glow, p.tint * (dark ? 0.2 : 0.12));
  const card = mix(dark ? '#171615' : '#FFFFFF', p.glow, dark ? p.tint * 0.22 : 0); const hi = dark ? mix(card, '#ffffff', 0.015) : card; const inner = mix(dark ? '#211F1E' : '#F6F6F4', p.glow, p.tint * (dark ? 0.25 : 0.1));
  const ink = dark ? '#F3F1EF' : '#191817'; const worst = dark ? inner : base;
  const fill = readable(dark ? p.glow : mix(p.glow, '#3a2a20', 0.08), card, dark ? '#ffffff' : '#000000', dark ? 3.2 : 3.05); const accent = readable(p.glow, worst, dark ? '#ffffff' : '#000000', 4.6);
  const v: Record<string, string> = {
    '--stock': base, '--page': base, '--card': card, '--card-hi': hi, '--inner': inner, '--sheet': inner, '--ink': ink, '--on-ink': dark ? '#0C0B0B' : '#FFFFFF',
    '--accent': accent, '--fill': fill, '--on-accent': inkOn(accent, '#0C0705', '#FFFFFF'), '--on-fill': inkOn(fill, '#0C0705', '#FFFFFF'),
    '--fill-2': dark ? mix(fill, '#ffffff', 0.38) : mix(fill, '#000000', 0.3), '--fill-3': dark ? mix(fill, '#ffffff', 0.74) : mix(fill, '#000000', 0.66),
    /** finished things: present, but no longer asking for anything */ '--done': mix(card, fill, dark ? 0.46 : 0.42), '--on-done': dark ? '#FFFFFF' : '#191817',
    '--wash': mix(card, ink, 0.06), '--rule': mix(card, ink, dark ? 0.11 : 0.1), '--rule-strong': mix(card, ink, dark ? 0.36 : 0.42), '--edge': mix(card, ink, dark ? 0.1 : 0.11), '--track': mix(card, ink, dark ? 0.12 : 0.11),
    '--quiet': readable(mix(card, ink, 0.6), mix(dark ? inner : base, ink, 0.05), ink, 4.6), '--tone': dark ? '#ffffff' : '#000000',
  };
  SLOTS.forEach((c0, i) => { const c = i ? c0 : fill; const col = readable(c, card, dark ? '#ffffff' : '#000000', dark ? 3 : 2.4); v[`--s${i + 1}`] = col; v[`--on-s${i + 1}`] = inkOn(col, '#0C0705', '#FFFFFF'); v[`--t${i + 1}`] = mix(card, col, dark ? 0.27 : 0.22); v[`--b${i + 1}`] = mix(card, col, dark ? 0.5 : 0.45); });
  return v;
}
export const inkContrast = (p: Paper, dark: boolean) => { const v = cssVars(p, dark); return contrast(v['--card'], v['--ink']); };
export const isLight = (hex: string) => lum(hex) > 0.4;

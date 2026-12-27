import { useEffect, useSyncExternalStore } from 'react';
import type { Settings } from '@/store/schema';
import { getSettings, useSettings } from '@/store/store';
import { bodyOf, headOf } from './fonts';
import { cssVars, paperFor } from './themes';

const mq = window.matchMedia('(prefers-color-scheme: dark)');
const useSystemDark = () => useSyncExternalStore((f) => { mq.addEventListener('change', f); return () => mq.removeEventListener('change', f); }, () => mq.matches);
export const useIsDark = () => { const s = useSettings(); const sys = useSystemDark(); return s.mode === 'dark' || (s.mode === 'auto' && sys); };

export function paint(s: Settings, dark: boolean) {
  const r = document.documentElement; const vars = cssVars(paperFor(s), dark);
  for (const [k, v] of Object.entries(vars)) r.style.setProperty(k, v);
  const h = headOf(s.fontHead); const b = bodyOf(s.fontBody); void h.load(); void b.load(); const set = (k: string, v: string) => r.style.setProperty(k, v);
  set('--head', h.stack); set('--head-w', String(h.weight)); set('--head-stretch', h.stretch ?? '100%'); set('--head-track', h.tracking ?? '0em'); set('--head-adj', String(h.size)); set('--head-case', h.caps ? 'uppercase' : 'none');
  // Script, serif and old-style headings never set the readouts: those stay in the text face, where numbers are quick to read.
  set('--fig', h.figures ? h.stack : b.stack); set('--fig-w', String(h.figures ? h.weight : 650)); set('--fig-adj', String(h.figures ? h.size : 0.92)); set('--fig-track', h.figures ? h.tracking ?? '0em' : '-0.035em');
  set('--body', b.stack); set('--scale', String(s.scale * b.size));
  r.dataset.corners = s.corners; r.dataset.density = s.density; r.dataset.motion = s.motion; r.dataset.dark = dark ? '1' : '';
  r.style.colorScheme = dark ? 'dark' : 'light'; r.style.background = '';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', vars['--page']);
  localStorage.setItem('saal-paint', JSON.stringify({ stock: vars['--page'], scheme: dark ? 'dark' : 'light' }));
}
export function usePaint() { const s = useSettings(); const dark = useIsDark(); useEffect(() => paint(s, dark), [s, dark]); }
// Printing always uses the light version, whatever is on screen.
if (typeof window !== 'undefined') { window.addEventListener('beforeprint', () => paint(getSettings(), false)); window.addEventListener('afterprint', () => { const s = getSettings(); paint(s, s.mode === 'dark' || (s.mode === 'auto' && mq.matches)); }); }

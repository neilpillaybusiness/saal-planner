import { useSyncExternalStore } from 'react';
/** Hash routes (#/calendar/month/2027-01-04) so the build works on any static host with no rewrites. */
const read = () => window.location.hash.replace(/^#\/?/, '').split('?')[0];
export const useRoute = (): string[] => { const h = useSyncExternalStore((f) => { window.addEventListener('hashchange', f); return () => window.removeEventListener('hashchange', f); }, read); return h ? h.split('/').map(decodeURIComponent) : ['today']; };
export const href = (...p: (string | number)[]) => '#/' + p.map((x) => encodeURIComponent(String(x))).join('/');
export const go = (...p: (string | number)[]) => { window.location.hash = href(...p).slice(1); };

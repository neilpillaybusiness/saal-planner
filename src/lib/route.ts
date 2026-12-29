import { useSyncExternalStore } from 'react';
import { swap } from '../ui/motion';
/** Hash routes (#/calendar/month/2027-01-04) so the build works on any static host with no rewrites. */
const read = () => window.location.hash.replace(/^#\/?/, '').split('?')[0];
const parts = (h: string) => h ? h.split('/').map(decodeURIComponent) : ['today'];
const loaded = new Set<string>();
const defaults = new Map<string, string>();
const listeners = new Set<() => void>();
let current = read();

/** Called inside Suspense, only after the real page has committed. */
export function pageReady(page: string) {
  loaded.add(page);
  const route = parts(current);
  if (route[0] !== page || route[1]) return;
  const selected = document.querySelector<HTMLAnchorElement>('#main .seg > a[aria-current="page"]');
  if (selected) {
    const target = parts(selected.hash.replace(/^#\/?/, '').split('?')[0]);
    if (target[0] === page && target[1]) defaults.set(page, target[1]);
  }
}

function changesPage(next: string) {
  const from = parts(current); const to = parts(next);
  const main = document.getElementById('main');
  if (!main || main.querySelector(':scope > .page[aria-busy="true"]') || document.querySelector('dialog[open]')) return false;
  if (from[0] !== to[0]) return to[0] !== 'welcome' && loaded.has(to[0]);
  if (from[1] === to[1]) return false;
  // Dates, record ids and deeper route parameters are not tabs.
  const links = [...main.querySelectorAll<HTMLAnchorElement>('.seg > a[href]')];
  const tabs = links.map((link) => parts(link.hash.replace(/^#\/?/, '').split('?')[0]))
    .filter((route) => route[0] === to[0] && route.length === 2);
  if (!tabs.length) return false;
  const fallback = defaults.get(to[0]) ?? tabs[0][1];
  const a = from[1] ?? fallback; const b = to[1] ?? fallback;
  return a !== b && tabs.some((route) => route[1] === a) && tabs.some((route) => route[1] === b);
}

function changed() {
  const next = read();
  const animate = next !== current && changesPage(next);
  swap(() => {
    if (read() !== next || current === next) return;
    current = next;
    for (const notify of [...listeners]) notify();
  }, { kind: 'page', instant: !animate });
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  if (listeners.size === 1) {
    window.addEventListener('hashchange', changed);
    current = read();
  }
  return () => {
    listeners.delete(notify);
    if (!listeners.size) window.removeEventListener('hashchange', changed);
  };
}
const snapshot = () => current;
export const useRoute = (): string[] => parts(useSyncExternalStore(subscribe, snapshot));
export const href = (...p: (string | number)[]) => '#/' + p.map((x) => encodeURIComponent(String(x))).join('/');
export const go = (...p: (string | number)[]) => { window.location.hash = href(...p).slice(1); };
/** Like go, but the page has changed by the time it returns, so a transition can photograph the result. */
export const goNow = (...p: (string | number)[]) => { if (href(...p) === window.location.hash) return; window.history.pushState(null, '', href(...p)); current = read(); for (const notify of [...listeners]) notify(); };

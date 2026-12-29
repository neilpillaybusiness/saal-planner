import { ArrowsClockwiseIcon, BarbellIcon, BookOpenIcon, BriefcaseIcon, CalendarBlankIcon, ChartLineUpIcon, ChatCircleIcon, CompassIcon, DotsThreeIcon, FlagIcon, GearSixIcon, GraphIcon, HouseSimpleIcon, NotebookIcon, NotePencilIcon, PlusIcon, SealCheckIcon, WalletIcon, type Icon } from '@phosphor-icons/react';
import { Component, lazy, Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useAi } from './ai/config';
import { BRAND, MAKER, YEAR } from './brand';
import { Gate } from './features/settings/Gate';
import { Notices } from './features/settings/Notices';
import { Capture } from './features/today/Capture';
import { clock, daysToGo, nowMin, phase, short, today } from './lib/date';
import { go, goNow, href, pageReady, useRoute } from './lib/route';
import { useSettings, useStore } from './store/store';
import { updatesItself, useSync, useUpdate } from './store/sync';
import { SyncBadge } from './store/SyncBadge';
import { usePaint } from './theme/apply';
import { Sheet, ToastHost } from './ui/kit';
import { exitRef, settleCards, swap, useThumb } from './ui/motion';
import './styles/shell.css';

const Ask = lazy(() => import('./features/ask/Ask'));
const Today = lazy(() => import('./features/today/Today'));
const pages: Record<string, ReturnType<typeof lazy>> = {
  today: Today,
  calendar: lazy(() => import('./features/calendar/Calendar')), goals: lazy(() => import('./features/goals/Goals')), habits: lazy(() => import('./features/habits/Habits')),
  maps: lazy(() => import('./features/maps/Maps')), body: lazy(() => import('./features/body/Body')), journal: lazy(() => import('./features/mind/Journal')), notes: lazy(() => import('./features/mind/Notes')),
  library: lazy(() => import('./features/library/Library')), money: lazy(() => import('./features/money/Money')), work: lazy(() => import('./features/work/Work')),
  plans: lazy(() => import('./features/plans/Plans')), patterns: lazy(() => import('./features/mind/Patterns')), assistant: lazy(() => import('./features/assistant/Assistant')), settings: lazy(() => import('./features/settings/Settings')), welcome: lazy(() => import('./features/setup/Setup')),
};
export const NAV: { id: string; name: string; icon: Icon; group: number; fixed?: boolean }[] = [
  { id: 'today', name: 'Today', icon: HouseSimpleIcon, group: 0, fixed: true }, { id: 'calendar', name: 'Calendar', icon: CalendarBlankIcon, group: 0, fixed: true },
  { id: 'goals', name: 'Goals', icon: FlagIcon, group: 1 }, { id: 'habits', name: 'Habits', icon: SealCheckIcon, group: 1 }, { id: 'assistant', name: 'Assistant', icon: ChatCircleIcon, group: 1, fixed: true }, { id: 'body', name: 'Body', icon: BarbellIcon, group: 2 }, { id: 'maps', name: 'Maps', icon: GraphIcon, group: 1 }, { id: 'money', name: 'Money', icon: WalletIcon, group: 2 }, { id: 'journal', name: 'Journal', icon: NotebookIcon, group: 3 },
  { id: 'work', name: 'Work', icon: BriefcaseIcon, group: 2 }, { id: 'plans', name: 'Plan finder', icon: CompassIcon, group: 1 }, { id: 'notes', name: 'Notes', icon: NotePencilIcon, group: 3 }, { id: 'library', name: 'Library', icon: BookOpenIcon, group: 3 }, { id: 'patterns', name: 'Patterns', icon: ChartLineUpIcon, group: 3 },
];
const TABS = ['today', 'calendar', 'goals'];
const LOCKED = ['body', 'journal'];
const LOGGING = ['habits', 'body', 'journal', 'patterns', 'money'];
const PILL = 8; // links that fit in the top bar; the rest live under More
export const usePlannerName = () => { const s = useSettings(); return s.title || (s.name ? `${s.name}’s planner` : BRAND.name); };

class Catch extends Component<{ children: ReactNode; at: string }, { err?: Error; at: string }> {
  state: { err?: Error; at: string } = { at: this.props.at };
  static getDerivedStateFromError(err: Error) { return { err }; }
  static getDerivedStateFromProps(p: { at: string }, s: { at: string }) { return p.at !== s.at ? { err: undefined, at: p.at } : null; }
  render() { return this.state.err ? <div className="page"><div className="page-head"><div><h1>This page hit a snag</h1><p>Your data is safe. Reload, and if it happens again export a backup from Settings. Details: {this.state.err.message}</p></div></div><button className="btn main" onClick={() => location.reload()}><ArrowsClockwiseIcon weight="bold" />Reload</button></div> : this.props.children; }
}

const menuExit = exitRef<HTMLDivElement>([{ opacity: 1, scale: '1' }, { opacity: 0, scale: '.96' }], 120);

/** A fallback must neither count as a visit nor mark a lazy chunk ready. */
function PageShown({ at }: { at: string }) {
  const tabs = useRef<HTMLElement | null>(null);
  useLayoutEffect(() => {
    pageReady(at);
    settleCards(at);
    tabs.current = document.querySelector<HTMLAnchorElement>('#main .seg > a[aria-current="page"]')?.parentElement ?? null;
  });
  useThumb(tabs);
  return null;
}


export default function App() {
  usePaint(); const { gate, booted } = useSync();
  const s = useSettings(); const waiting = !booted && !s.onboarded; // an empty device hears from the server first: it may need a password, or have a planner to fetch
  const ai = !!useAi().config; const { ready, broken } = useStore(); const route = useRoute(); const at = pages[route[0]] ? route[0] : 'today';
  const pill = useRef<HTMLElement>(null); useThumb(pill);
  const title = usePlannerName(); const menu = useRef<HTMLDivElement>(null); const [all, setAll] = useState(false); const [more, setMore] = useState(false); const [capture, setCapture] = useState(false);
  useEffect(() => { if (ready && !gate && !waiting && !s.onboarded && at !== 'welcome') go('welcome'); }, [ready, gate, waiting, s.onboarded, at]);
  useLayoutEffect(() => { window.scrollTo({ left: 0, top: 0, behavior: 'instant' }); setMore(false); setAll(false); }, [at]);
  useEffect(() => { const n = NAV.find((x) => x.id === at); document.title = `${n?.name ?? 'Settings'} · ${title}`; }, [at, title]);
  useEffect(() => { if (!more) return; const off = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === 'Escape' : !menu.current?.contains(e.target as Node)) setMore(false); }; window.addEventListener('pointerdown', off); window.addEventListener('keydown', off); return () => { window.removeEventListener('pointerdown', off); window.removeEventListener('keydown', off); }; }, [more]);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (e.metaKey || e.ctrlKey || e.altKey ? !(e.key === 'k' && (e.metaKey || e.ctrlKey)) : /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable || document.querySelector('dialog[open]')) return;
      if (e.key === 'n' || e.key === 'k') { e.preventDefault(); setCapture(true); } else if (e.key === 'a') document.querySelector<HTMLButtonElement>('.ask-on')?.click(); else if (e.key === 't') go('today');
      else if (e.key === 'y' || e.key === 'm' || e.key === 'w') {
        const view = e.key === 'y' ? 'year' : e.key === 'm' ? 'month' : 'week';
        const calendar = document.querySelector('#main .cal-page');
        if (!calendar) go('calendar', view);
        else swap(() => goNow('calendar', view), {
          kind: 'fade',
          instant: document.documentElement.hasAttribute('data-vt') || calendar.classList.contains(`v-${view}`),
        });
      }
    };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);
  if (!ready || waiting || (!gate && !s.onboarded && at !== 'welcome')) return null; // the last one: setup is on its way, so do not flash Today first
  if (gate) return <><Gate /><ToastHost /></>;
  const Page = pages[at]; const nav = NAV.filter((n) => (n.id === 'assistant' ? ai || at === 'assistant' : n.fixed || !s.off.includes(n.id))); const rest = [...nav.slice(PILL), { id: 'settings', name: 'Look and settings', icon: GearSixIcon, group: 4 }]; const under = rest.find((n) => n.id === at);
  const link = (n: { id: string; name: string; icon: Icon }, i = 0) => <a key={n.id} className={`n${i}`} href={href(n.id)} aria-current={at === n.id ? 'page' : undefined}><n.icon size={19} weight={at === n.id ? 'fill' : 'bold'} aria-hidden /><span>{n.name}</span></a>;
  if (at === 'welcome') return <><Suspense fallback={null}><Catch at={at}><Page /><PageShown at={at} /></Catch></Suspense><ToastHost /></>;
  return (
    <div className="shell">
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>Skip to the page</a>
      <header className="shell-top">
        <a className="brand" href={href('today')}><Mark /><span className="head">{title}</span></a>
        <nav ref={pill} className="pill" aria-label="Main">{nav.slice(0, PILL).map(link)}<div className="pill-more" ref={menu}><button type="button" aria-expanded={more} aria-current={under ? 'page' : undefined} onClick={() => setMore(!more)}>{under ? <under.icon size={19} weight="fill" aria-hidden /> : <DotsThreeIcon size={19} weight="bold" aria-hidden />}<span>{under?.name ?? 'More'}</span></button>{more && <div ref={menuExit} className="pill-menu">{nav.slice(PILL - 3, PILL).map((n, i) => link(n, 90 + i))}{rest.map((n) => link(n))}</div>}</div></nav>
        <div className="top-end"><Clock h24={s.h24} /><button type="button" className="btn main nav-add" onClick={() => setCapture(true)} title="Add or find (N)"><PlusIcon weight="bold" size={18} aria-hidden />Add</button></div>
      </header>
      <Notices />
      {broken && <p className="shell-warn" role="alert">{broken}</p>}
      {phase() === 'before' && LOGGING.includes(at) && <p className="shell-note">{LOCKED.includes(at) ? 'This opens on 1 January. Until then you can look around, and nothing is recorded on the wrong day.' : 'The year has not started. Set things up now; ticking off and logging open on 1 January.'}</p>}
      <main id="main" tabIndex={-1}><Catch at={route.join('/')}><Suspense fallback={<div className="page" aria-busy="true" />}>{phase() === 'before' && LOCKED.includes(at) ? <fieldset disabled className="shell-lock"><Page /></fieldset> : <Page />}<PageShown at={at} /></Suspense></Catch></main>
      <Credit />
      <nav className="tabbar" aria-label="Main">
        {nav.filter((n) => TABS.includes(n.id)).slice(0, 2).map((n) => link(n))}
        <button type="button" className="tab-add" aria-label="Add something" onClick={() => setCapture(true)}><PlusIcon size={24} weight="bold" /></button>
        {nav.filter((n) => n.id === 'goals').map((n) => link(n))}
        <button type="button" onClick={() => setAll(true)} aria-expanded={all}><DotsThreeIcon size={20} weight="bold" aria-hidden /><span>More</span></button>
      </nav>
      {all && <Sheet title="Everything" onClose={() => setAll(false)}><div className="more-grid">{nav.filter((n) => !TABS.includes(n.id)).map((n) => link(n))}{link({ id: 'settings', name: 'Look and settings', icon: GearSixIcon })}</div><SyncBadge /></Sheet>}
      {ai && <Suspense fallback={null}><Ask /></Suspense>}
      {capture && <Capture onClose={() => setCapture(false)} />}
      <ToastHost />
    </div>
  );
}
/** One quiet line under every page. */
export function Credit() {
  const { info } = useUpdate();
  return <footer className="credit"><span>Made by <a href={MAKER.url} target="_blank" rel="noopener noreferrer">{MAKER.name}</a></span><a href={MAKER.code} target="_blank" rel="noopener noreferrer">GitHub</a>{info?.newer && !updatesItself(info) && <a href={href('settings', 'updates')}>Update ready</a>}</footer>;
}
/** Twelve months around a lit day. */
export const Mark = () => <svg className="mark" viewBox="0 0 40 40" aria-hidden><rect width="40" height="40" rx="11" fill="var(--fill)" /><circle cx="20" cy="20" r="11" fill="none" stroke="var(--on-fill)" strokeWidth="3.4" strokeDasharray="3.6 2.16" transform="rotate(-99 20 20)" /><circle cx="20" cy="20" r="4.2" fill="var(--on-fill)" /></svg>;
function Clock({ h24 }: { h24: boolean }) { const [m, setM] = useState(nowMin); useEffect(() => { const i = setInterval(() => setM(nowMin()), 10_000); return () => clearInterval(i); }, []); const p = phase(); return <p className="clock">{p === 'before' ? <><b>{daysToGo()} {daysToGo() === 1 ? 'day' : 'days'}</b><span>until {YEAR}</span></> : p === 'after' ? <><b>{YEAR}</b><span>is complete</span></> : <><b>{clock(m, h24)}</b><span>{short(today())}</span></>}</p>; }

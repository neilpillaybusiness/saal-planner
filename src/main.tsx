import './styles/base.css'; // first, so every later stylesheet can override it
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import * as store from './store/store';
import { startSync } from './store/sync';
import './features/mind/focusStore'; // finishes a focus round that ended while the page was closed
import './styles/motion.css';
import './styles/motion-pages.css';

if (import.meta.env.DEV) (window as unknown as { saal: typeof store }).saal = store; // for tools/shot.mjs
void store.start().then(async () => {
  // A sample year loaded by an earlier version sat in the wrong year: take it out and offer setup again.
  if (localStorage.getItem('saal-sample') && !localStorage.getItem('saal-sample-year')) { (await import('./data/sample')).clearSample(); store.setSettings({ onboarded: undefined }); }
  await startSync();
});
// Arrow keys move and choose inside any group of options, as people expect from radio buttons.
document.addEventListener('keydown', (e) => {
  const at = (e.target as HTMLElement).closest?.('[role=radio]'); const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; const group = at?.closest('[role=radiogroup]'); if (!at || !step || !group) return;
  const all = [...group.querySelectorAll<HTMLElement>('[role=radio]:not(:disabled)')]; const next = all[(all.indexOf(at as HTMLElement) + step + all.length) % all.length]; e.preventDefault(); next.focus(); next.click();
});
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

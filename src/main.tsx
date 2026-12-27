import './styles/base.css'; // first, so every later stylesheet can override it
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import * as store from './store/store';
import { startSync } from './store/sync';
import './features/mind/focusStore'; // finishes a focus round that ended while the page was closed

if (import.meta.env.DEV) (window as unknown as { saal: typeof store }).saal = store; // for tools/shot.mjs
void store.start().then(async () => {
  // A sample year loaded by an earlier version sat in the wrong year: take it out and offer setup again.
  if (localStorage.getItem('saal-sample') && !localStorage.getItem('saal-sample-year')) { (await import('./data/sample')).clearSample(); store.setSettings({ onboarded: undefined }); }
  await startSync();
});
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);

import { useState } from 'react';
import { Credit, Mark } from '@/App';
import { BRAND } from '@/brand';
import { unlock, useSync } from '@/store/sync';
import { Field } from '@/ui/kit';
import { enter, still } from '@/ui/motion';
import './settings.css';

/** Called only by a successful password submission, never by startup or
 * an ordinary sync. The store can commit before or after unlock resolves. */
function revealPlanner() {
  if (still() || document.hidden) return;
  const root = document.getElementById('root');
  if (!root) return;
  const reveal = () => {
    const planner = root.querySelector<HTMLElement>('.shell, main.su');
    if (!planner) return false;
    if (still()) return true;
    // Transforming the shell itself would temporarily re-anchor fixed bars.
    const surfaces = planner.classList.contains('shell')
      ? [...planner.querySelectorAll<HTMLElement>(':scope > .shell-top, :scope > #main, :scope > .credit, :scope > .tabbar, :scope > .shell-note, :scope > .shell-warn')]
      : [planner];
    for (const surface of surfaces) {
      enter(surface, [
        { opacity: 0, translate: '0 12px' },
        { opacity: 1, translate: '0 0' },
      ], 520);
    }
    return true;
  };
  if (reveal()) return;
  const observer = new MutationObserver(() => {
    if (still() || document.hidden || reveal()) observer.disconnect();
  });
  observer.observe(root, { childList: true, subtree: true });
}

/** The front door of a private planner. Nothing behind it is drawn until the password is right. */
export function Gate() {
  const { problem, host = 'own' } = useSync(); const [pass, setPass] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true); setErr('');
    try { await unlock(pass); }
    catch (e) { setErr((e as Error).message); setBusy(false); return; }
    revealPlanner();
  };
  return <main className="gate"><Mark />{problem ? <Missing what={problem} host={host} /> : <form className="stack" onSubmit={(e) => { e.preventDefault(); void go(); }}><h1>{BRAND.name}</h1>
    <Field label="Password"><input className="input" type="password" name="password" autoComplete="current-password" autoFocus required value={pass} onChange={(e) => setPass(e.target.value)} /></Field>
    {err && <p role="alert" className="st-bad">{err}</p>}<button className="btn main big" disabled={busy}>{busy ? 'Opening' : 'Open my planner'}</button><p className="quiet small">Forgotten it? Change PLANNER_PASSWORD where this planner is hosted, then deploy again. Your planner is kept.</p></form>}<Credit /></main>;
}
function Missing({ what, host }: { what: 'database' | 'password'; host: 'vercel' | 'render' | 'own' }) {
  if (host !== 'vercel') return <div className="stack"><h1>Almost there</h1><p>{what === 'database' ? 'This planner needs a database, because this host forgets its files. Make a free one at neon.com and copy its connection string.' : 'This planner needs a password of at least 8 characters.'}</p><ol><li>Open this service {host === 'render' ? 'on Render, then Environment' : 'where it is hosted, and find its environment variables'}.</li><li>Set {what === 'database' ? 'DATABASE_URL to the connection string' : 'PLANNER_PASSWORD to the password you want'}.</li><li>Save, and let it start again.</li></ol><button type="button" className="btn main big" onClick={() => location.reload()}>Check again</button></div>;
  return <div className="stack"><h1>Almost there</h1>{what === 'database' ? <><p>This planner needs a database to keep your devices in step. In your Vercel project:</p><ol><li>Open Storage and press Create Database.</li><li>Choose Neon, then the free plan, and connect it to this project.</li><li>Open Deployments and redeploy the latest one.</li></ol></> : <><p>This planner needs a password of at least 8 characters. In your Vercel project:</p><ol><li>Open Settings, then Environment Variables.</li><li>Add PLANNER_PASSWORD, with the password you want.</li><li>Open Deployments and redeploy the latest one.</li></ol></>}<button type="button" className="btn main big" onClick={() => location.reload()}>Check again</button></div>;
}

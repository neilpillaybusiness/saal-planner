import { useState } from 'react';
import { Credit, Mark } from '@/App';
import { BRAND } from '@/brand';
import { unlock, useSync } from '@/store/sync';
import { Field } from '@/ui/kit';
import './settings.css';

/** The front door of a private planner. Nothing behind it is drawn until the password is right. */
export function Gate() {
  const { problem } = useSync(); const [pass, setPass] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const go = async () => { setBusy(true); setErr(''); try { await unlock(pass); } catch (e) { setErr((e as Error).message); setBusy(false); } };
  return <main className="gate"><Mark />{problem ? <Missing what={problem} /> : <form className="stack" onSubmit={(e) => { e.preventDefault(); void go(); }}><h1>{BRAND.name}</h1>
    <Field label="Password"><input className="input" type="password" name="password" autoComplete="current-password" autoFocus required value={pass} onChange={(e) => setPass(e.target.value)} /></Field>
    {err && <p role="alert" className="st-bad">{err}</p>}<button className="btn main big" disabled={busy}>{busy ? 'Opening' : 'Open my planner'}</button><p className="quiet small">Forgotten it? Change PLANNER_PASSWORD where this planner is hosted, then deploy again. Your planner is kept.</p></form>}<Credit /></main>;
}
function Missing({ what }: { what: 'database' | 'password' }) {
  return <div className="stack"><h1>Almost there</h1>{what === 'database' ? <><p>This planner needs a database to keep your devices in step. In your Vercel project:</p><ol><li>Open Storage and press Create Database.</li><li>Choose Neon, then the free plan, and connect it to this project.</li><li>Open Deployments and redeploy the latest one.</li></ol></> : <><p>This planner needs a password of at least 8 characters. In your Vercel project:</p><ol><li>Open Settings, then Environment Variables.</li><li>Add PLANNER_PASSWORD, with the password you want.</li><li>Open Deployments and redeploy the latest one.</li></ol></>}<button type="button" className="btn main big" onClick={() => location.reload()}>Check again</button></div>;
}

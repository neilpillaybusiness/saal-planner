import { useState } from 'react';
import { MAKER } from '@/brand';
import { say } from '@/store/store';
import { checkUpdate, installUpdate, openNew, setUpdater, updatesItself, useSync, useUpdate, type Update } from '@/store/sync';
import { Block } from '@/ui/kit';
import workflow from './update-planner.yml?raw';

const FILE = '.github/workflows/update-planner.yml'; const out = { target: '_blank', rel: 'noopener noreferrer' };
const when = (t: number) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });
const addUpdater = (repo: string) => `https://github.com/${repo}/new/main?filename=${encodeURIComponent(FILE)}&value=${encodeURIComponent(workflow)}`;
/** The key may start this one updater and nothing else. */
const newKey = (repo: string) => `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'Planner updates', description: `Lets my planner install its own updates. Choose “Only select repositories”, then ${repo}.`, target_name: repo.split('/')[0], expires_in: '366', actions: 'write' })}`;

/** Check, press, done. New code next to private data is only ever installed by the owner's own press. */
export function Updates() {
  const { server, user, locked } = useSync(); const { info, step, error } = useUpdate(); const [busy, setBusy] = useState(false); const [bad, setBad] = useState('');
  const look = async () => { setBusy(true); setBad(''); try { const u = await checkUpdate(true); if (!u?.newer) say('You have the newest version'); } catch (e) { setBad((e as Error).message); } finally { setBusy(false); } };
  if (!server) return <Block title="Updates"><p className="st-text">This planner is running without its server, so it cannot look for updates. New versions are on <a href={MAKER.code} {...out}>GitHub</a>.</p></Block>;
  const newer = !!info?.newer; const going = step === 'going'; const itself = !!info && updatesItself(info);
  return <><Block id="updates" title="Updates" aside={info ? `Version ${info.version}` : undefined}>
    <div aria-live="polite">{step === 'done' ? <p className="st-text"><b>Version {info?.version} is installed.</b> Reload to use it.</p>
      : going ? <p className="st-text"><b>Installing version {info?.latest}.</b> It takes two or three minutes. You can carry on using the planner.<span className="st-going" aria-hidden><i /></span></p>
      : step === 'slow' ? <p className="st-text"><b>This is taking longer than usual.</b> Your planner still works as before. Check again in a few minutes.</p>
      : <p className="st-text">{newer ? <><b>Version {info!.latest} is ready.</b> Your planner’s data stays where it is.</> : info?.latest ? 'You have the newest version.' : 'Press the button to look for a new version.'}{newer && itself && !info!.press && ' Vercel is putting it online by itself, which takes a few minutes.'}</p>}</div>
    {(error || bad) && <p role="alert" className="st-bad">{error || bad}</p>}
    <div className="row wrap">{step === 'done' ? <button type="button" className="btn main big" onClick={() => void openNew()}>Reload</button> : newer && info!.press && <button type="button" className="btn main big" disabled={going} onClick={() => void installUpdate()}>{going ? 'Installing' : 'Update now'}</button>}
      {!going && step !== 'done' && <button type="button" className={newer ? 'btn' : 'btn main'} disabled={busy} onClick={() => void look()}>{busy ? 'Checking' : 'Check for updates'}</button>}{newer && <a className="btn bare" href={`${MAKER.code}/commits/main`} {...out}>What changed</a>}</div>
    {newer && !info!.press && !itself && <ByHand info={info!} />}
    <p className="quiet small st-after">It looks a few times a day by itself{info?.at ? `. Last looked ${when(info.at)}` : ''}. Nothing is installed until you say so{itself ? ', except that Vercel follows this project directly' : ''}.</p></Block>
    {info && user && locked && info.host !== 'own' && <OnePress info={info} />}</>;
}
function ByHand({ info }: { info: Update }) {
  if (info.host === 'render') return <p className="st-text st-after">For now: on Render, open this service, press Manual Deploy, then Deploy latest commit.</p>;
  if (info.host === 'vercel' && info.repo) return <ol className="st-steps st-after"><li>The first time, <a href={addUpdater(info.repo)} {...out}>add the updater to your copy</a> and press Commit changes. It updates straight away.</li><li>After that, open <a href={`https://github.com/${info.repo}/actions/workflows/update-planner.yml`} {...out}>your updater</a> and press Run workflow. Or set up one-press updates below, and never leave the planner.</li></ol>;
  return <p className="st-text st-after">Download the new version, copy your <code>data</code> folder into it, and start it. If you used git, run <code>git pull</code>, then <code>npm ci && npm run build</code>.</p>;
}
/** Once, so that Update now can do the rest. */
function OnePress({ info }: { info: Update }) {
  const [key, setKey] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState(''); const link = info.host === 'render' || updatesItself(info);
  const save = async (k: string, ok: string) => { setBusy(true); setErr(''); try { await setUpdater(k); setKey(''); say(ok); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } };
  if (info.press) return <Block title="One-press updates" aside="On"><p className="st-text">When there is a new version, Update now installs it from here.</p><div className="row wrap"><button type="button" className="btn" disabled={busy} onClick={() => void save('', 'One-press updates are off')}>Turn off</button></div>{err && <p role="alert" className="st-bad">{err}</p>}</Block>;
  return <Block title="One-press updates" aside="Set up once"><p className="st-text">Then a press on Update now does everything, without leaving the planner.</p>
    {info.host === 'render' ? <ol className="st-steps"><li>On <a href="https://dashboard.render.com" {...out}>Render</a>, open this service, then Settings.</li><li>Find Deploy Hook and copy the link.</li><li>Paste it here.</li></ol>
      : link ? <ol className="st-steps"><li>On <a href="https://vercel.com/dashboard" {...out}>Vercel</a>, open this project, then Settings, then Git.</li><li>Under Deploy Hooks, type any name, type <code>main</code> as the branch, and press Create Hook.</li><li>Copy the link and paste it here.</li></ol>
      : info.repo ? <ol className="st-steps"><li><a href={addUpdater(info.repo)} {...out}>Add the updater to your copy</a> and press Commit changes. Skip this if you have done it before.</li><li><a href={newKey(info.repo)} {...out}>Make a key on GitHub</a>. Under Repository access choose Only select repositories, then <b>{info.repo.split('/')[1]}</b>. Press Generate token and copy it.</li><li>Paste it here.</li></ol> : <p className="st-text">Connect this Vercel project to a copy on GitHub first.</p>}
    <form className="stack st-form" onSubmit={(e) => { e.preventDefault(); if (key.trim()) void save(key.trim(), 'One-press updates are on'); }}><label className="field"><span>{link ? 'The link' : 'The key'}</span><input className="input" type="password" autoComplete="off" spellCheck={false} data-1p-ignore data-lpignore="true" value={key} placeholder={link ? 'https://api.…' : 'github_pat_…'} onChange={(e) => { setKey(e.target.value); setErr(''); }} /></label>{err && <p role="alert" className="st-bad">{err}</p>}<div><button className="btn main" disabled={busy || !key.trim()}>{busy ? 'Checking' : 'Save'}</button></div></form>
    <p className="quiet small st-after">It can start an update and nothing else. It is kept on your own server, encrypted with your password, and never shown again. If you change the password, paste it again.{link ? '' : ' GitHub ends it after a year.'}</p></Block>;
}

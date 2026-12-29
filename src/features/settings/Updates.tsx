import { useState } from 'react';
import { MAKER } from '@/brand';
import { say } from '@/store/store';
import { checkUpdate, useSync, useUpdate, updatesItself } from '@/store/sync';
import { Block } from '@/ui/kit';
import workflow from './update-planner.yml?raw';

const FILE = '.github/workflows/update-planner.yml';
const day = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
/** Tells the owner about a new version. Installing it is always their own click, because it is new code next to private data. */
export function Updates() {
  const { server } = useSync(); const { info } = useUpdate(); const [busy, setBusy] = useState(false); if (!server || !info) return null;
  const look = async () => { setBusy(true); try { const u = await checkUpdate(true); say(u?.newer ? `Version ${u.latest} is ready` : 'You have the newest version'); } catch (e) { say((e as Error).message); } finally { setBusy(false); } };
  const repo = info.repo && `https://github.com/${info.repo}`;
  return <Block id="updates" title="Updates" aside={`Version ${info.version}`}>
    <p className="st-text">{info.newer ? `Version ${info.latest} is ready. Your planner’s data stays where it is.` : info.latest ? 'You have the newest version.' : 'It has not reached GitHub yet.'} It looks on GitHub a few times a day{info.at ? `, last on ${day(info.at)}` : ''}, and nothing is installed until you say so.</p>
    {updatesItself(info) && <p className="st-text">This planner is connected to the project itself, so Vercel puts each new version online within a few minutes. There is nothing to press.</p>}
    {info.newer && info.host === 'vercel' && repo && !updatesItself(info) && <ol className="st-steps"><li>The first time, <a href={`${repo}/new/main?filename=${encodeURIComponent(FILE)}&value=${encodeURIComponent(workflow)}`} target="_blank" rel="noopener noreferrer">add the updater to your copy</a> and press Commit changes. It updates straight away.</li><li>After that, open <a href={`${repo}/actions/workflows/update-planner.yml`} target="_blank" rel="noopener noreferrer">your updater</a> and press Run workflow.</li><li>Vercel puts the new version online in a minute or two.</li></ol>}
    {info.newer && info.host === 'render' && <p className="st-text">On Render, open this service, press Manual Deploy, then Deploy latest commit.</p>}
    {info.newer && info.host !== 'render' && !(info.host === 'vercel' && repo) && <p className="st-text">Download the new version, copy your <code>data</code> folder into it, and start it. If you used git, run <code>git pull</code>, then <code>npm ci && npm run build</code>.</p>}
    <div className="row wrap"><button type="button" className="btn" disabled={busy} onClick={() => void look()}>{busy ? 'Looking' : 'Look now'}</button>{info.newer && <a className="btn" href={`${MAKER.code}/commits/main`} target="_blank" rel="noopener noreferrer">What changed</a>}</div></Block>;
}

import { useEffect, useRef, useState } from 'react';
import { ArrowsClockwiseIcon, DownloadSimpleIcon } from '@phosphor-icons/react';
import { href } from '@/lib/route';
import { updatesItself, useSync, useUpdate } from '@/store/sync';
import { backUp, EVERY, useBackup } from './Backups';
import './settings.css';

const LATER = 'saal-later'; type Later = Record<string, number>;
const read = (): Later => { try { return JSON.parse(localStorage.getItem(LATER) ?? '{}') as Later; } catch { return {}; } };
/** Two things worth interrupting for, one at a time, at the top of every page: a new version, and a backup that is due. */
export function Notices() {
  const { info } = useUpdate(); const { booted } = useSync(); const { due, how } = useBackup(); const [later, setLater] = useState(read); const done = useRef(false);
  const wait = (key: string, days: number) => { const next = { [key]: Date.now() + days * 86_400_000, ...Object.fromEntries(Object.entries(read()).filter(([k, t]) => k !== key && t > Date.now())) }; localStorage.setItem(LATER, JSON.stringify(next)); setLater(next); };
  // A phone shows a question for every download, so it is asked there instead.
  const quiet = how === 'auto' && matchMedia('(pointer: fine)').matches;
  useEffect(() => { if (!booted || !due || !quiet || done.current) return; done.current = true; backUp('Your 15 day backup is in your downloads'); }, [booted, due, quiet]);
  const version = info?.newer && !updatesItself(info) ? info.latest! : ''; const v = `v${version}`;
  if (version && !((later[v] ?? 0) > Date.now())) return <aside className="shell-note st-notice" aria-label="New version"><ArrowsClockwiseIcon size={20} weight="bold" aria-hidden /><p><b>A new version is ready.</b> Your planner’s data stays where it is.</p><div className="row"><a className="btn main" href={href('settings', 'account')} onClick={() => setTimeout(() => document.getElementById('updates')?.scrollIntoView({ block: 'center' }), 400)}>Update</a><button type="button" className="btn bare" onClick={() => wait(v, 1)}>Tomorrow</button></div></aside>;
  if (booted && due && !quiet && !((later.backup ?? 0) > Date.now())) return <aside className="shell-note st-notice" aria-label="Backup"><DownloadSimpleIcon size={20} weight="bold" aria-hidden /><p><b>Time for a backup.</b> It has been {EVERY} days or more. It saves one file to this device.</p><div className="row"><button type="button" className="btn main" onClick={() => backUp()}>Back up now</button><button type="button" className="btn bare" onClick={() => wait('backup', 3)}>Later</button></div></aside>;
  return null;
}

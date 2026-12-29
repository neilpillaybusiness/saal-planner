import { useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowsClockwiseIcon, DownloadSimpleIcon } from '@phosphor-icons/react';
import { href, useRoute } from '@/lib/route';
import { installUpdate, openNew, updatesItself, useSync, useUpdate } from '@/store/sync';
import { backUp, EVERY, useBackup } from './Backups';
import './settings.css';

const LATER = 'saal-later'; type Later = Record<string, number>;
const read = (): Later => { try { return JSON.parse(localStorage.getItem(LATER) ?? '{}') as Later; } catch { return {}; } };
/** Two things worth interrupting for, one at a time, at the top of every page: a new version, and a backup that is due. */
export function Notices() {
  const { info, step, error } = useUpdate(); const { booted } = useSync(); const { due, how } = useBackup(); const route = useRoute(); const there = route[0] === 'settings' && route[1] === 'updates'; /* that page already says it */ const [later, setLater] = useState(read); const done = useRef(false);
  const wait = (key: string, days: number) => { const next = { [key]: Date.now() + days * 86_400_000, ...Object.fromEntries(Object.entries(read()).filter(([k, t]) => k !== key && t > Date.now())) }; localStorage.setItem(LATER, JSON.stringify(next)); setLater(next); };
  // A phone shows a question for every download, so it is asked there instead.
  const quiet = how === 'auto' && matchMedia('(pointer: fine)').matches;
  useEffect(() => { if (!booted || !due || !quiet || done.current) return; done.current = true; backUp('Your 15 day backup is in your downloads'); }, [booted, due, quiet]);
  const version = info?.newer && (info.press || !updatesItself(info)) ? info.latest! : ''; const v = `v${version}`; const box = (body: ReactNode, buttons: ReactNode) => <aside className="shell-note st-notice" aria-label="New version"><ArrowsClockwiseIcon size={20} weight="bold" aria-hidden /><p aria-live="polite">{body}</p><div className="row">{buttons}</div></aside>;
  if (there) return null;
  if (step === 'done') return box(<><b>Version {info?.version} is installed.</b> Reload to use it.</>, <button type="button" className="btn main" onClick={() => void openNew()}>Reload</button>);
  if (step === 'going') return box(<><b>Installing version {info?.latest}.</b> It takes two or three minutes. Carry on as you like.</>, null);
  if (version && error) return box(<><b>The update did not start.</b> {error}</>, <a className="btn main" href={href('settings', 'updates')}>Open updates</a>);
  if (version && !((later[v] ?? 0) > Date.now())) return box(<><b>A new version is ready.</b> Your planner’s data stays where it is.</>, <>{info!.press ? <button type="button" className="btn main" onClick={() => void installUpdate()}>Update now</button> : <a className="btn main" href={href('settings', 'updates')}>Update</a>}<button type="button" className="btn bare" onClick={() => wait(v, 1)}>Tomorrow</button></>);
  if (booted && due && !quiet && !((later.backup ?? 0) > Date.now())) return <aside className="shell-note st-notice" aria-label="Backup"><DownloadSimpleIcon size={20} weight="bold" aria-hidden /><p><b>Time for a backup.</b> It has been {EVERY} days or more. It saves one file to this device.</p><div className="row"><button type="button" className="btn main" onClick={() => backUp()}>Back up now</button><button type="button" className="btn bare" onClick={() => wait('backup', 3)}>Later</button></div></aside>;
  return null;
}

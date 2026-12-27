import { useEffect, useRef, useState } from 'react';
import { today } from '@/lib/date';
import { say, useSettings } from '@/store/store';
import { ring } from './bell';
import { addSit } from './data';
import { elapsed, mmss, phaseAt, sitMins, type Pattern } from './sit.logic';
import { useWakeLock } from './useWakeLock';

/** Full-screen session. All timing comes from timestamps, so a hidden tab cannot drift. */
export function SitRun({ pattern, mins, every, volume, onClose }: { pattern: Pattern; mins: number; every: number; volume: number; onClose: () => void }) {
  const total = mins * 60;
  const dialog = useRef<HTMLDialogElement>(null); const arc = useRef<SVGCircleElement>(null); const halo = useRef<HTMLDivElement>(null);
  const clock = useRef({ start: Date.now(), paused: 0, pausedAt: undefined as number | undefined, logged: false, bells: 0 });
  const [secs, setSecs] = useState(0); const [paused, setPaused] = useState(false); const [done, setDone] = useState(false);
  const { motion } = useSettings();
  const still = motion === 'calm' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const read = () => elapsed(clock.current.start, Date.now(), clock.current.paused, clock.current.pausedAt);
  const record = () => {
    const c = clock.current; const n = sitMins(Math.min(total, read()));
    if (c.logged || !n) return 0;
    c.logged = true; addSit(today(), n, pattern.name); return n;
  };
  const leave = () => { const n = record(); if (n && !done) say(`Logged ${n} min of sitting`); onClose(); };

  useEffect(() => { const d = dialog.current!; if (!d.open) d.showModal(); return () => void record(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useWakeLock(!done && !paused);
  useEffect(() => {
    if (done || paused) return;
    let frame = 0;
    const tick = () => {
      const t = read(); const now = phaseAt(pattern, t);
      // The ring is how full the lungs are. The silent timer has no breath, so it shows time passed.
      const level = t >= total ? 1 : now ? now.level : t / total;
      if (arc.current) { arc.current.style.strokeDashoffset = String(1 - level); arc.current.style.opacity = level > 0.004 ? '1' : '0'; }
      if (halo.current) halo.current.style.opacity = String(level);
      setSecs(Math.floor(t * 4) / 4);
      const due = pattern.phases.length || !every ? 0 : Math.floor(Math.min(t, total - 1) / (every * 60));
      if (due > clock.current.bells) { clock.current.bells = due; ring(volume); }
      if (t >= total) { record(); setDone(true); ring(volume); return true; }
      return false;
    };
    const loop = () => { if (!tick()) frame = requestAnimationFrame(loop); };
    loop();
    const background = setInterval(() => { if (document.hidden) tick(); }, 1000);
    return () => { cancelAnimationFrame(frame); clearInterval(background); };
  }, [done, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = () => {
    const c = clock.current;
    if (c.pausedAt) { c.paused += Date.now() - c.pausedAt; c.pausedAt = undefined; setPaused(false); }
    else { c.pausedAt = Date.now(); setPaused(true); }
  };
  const now = phaseAt(pattern, secs);
  const cue = done ? 'Done' : paused ? 'Paused' : now ? now.cue : 'Sit';
  const minsDone = Math.min(mins, secs / 60);
  return <dialog ref={dialog} className="sit-run" aria-labelledby="sit-title" onCancel={(e) => { e.preventDefault(); leave(); }}>
    <div className="sit-top"><h2 id="sit-title">{pattern.name}</h2></div>
    <div className="sit-stage">
      <div className="sit-orb">
        {!still && <div ref={halo} className="sit-halo" aria-hidden />}
        <svg viewBox="0 0 400 400" aria-hidden focusable="false">
          <circle className="sit-track" cx="200" cy="200" r="186" />
          {!still && <circle ref={arc} className="sit-arc" cx="200" cy="200" r="186" pathLength="1" transform="rotate(-90 200 200)" />}
        </svg>
        <div className="sit-in">
          <p className="sit-cue head" aria-live="polite">{cue}</p>
          {done ? <p className="fig quiet">{mins} min logged</p> : now ? <p className="sit-count"><b className="head num">{now.count}</b><span className="fig quiet">of {now.of}</span></p> : <p className="sit-count"><b className="head num">{mmss(secs)}</b><span className="fig quiet">sat so far</span></p>}
          {still && now && !done && <ol className="sit-pips" aria-hidden>{Array.from({ length: now.of }, (_, i) => <li key={i} data-on={i < now.count || undefined} />)}</ol>}
        </div>
      </div>
      <p className="fig quiet sit-left">{mmss(total - secs)} left</p>
    </div>
    <ol className="sit-pips sit-minutes" aria-label={`${Math.floor(minsDone)} of ${mins} minutes done`}>{Array.from({ length: mins }, (_, i) => <li key={i} data-on={i < Math.floor(minsDone) || undefined} />)}</ol>
    <div className="sit-foot">
      {done ? <button type="button" className="btn main big" onClick={onClose}>Close</button> : <>
        <button type="button" className="btn big" onClick={toggle}>{paused ? 'Resume' : 'Pause'}</button>
        <button type="button" className="btn big" onClick={leave}>End now</button></>}
    </div>
  </dialog>;
}

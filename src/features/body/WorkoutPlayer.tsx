import { PauseIcon } from '@phosphor-icons/react/dist/csr/Pause';
import { PlayIcon } from '@phosphor-icons/react/dist/csr/Play';
import { SkipBackIcon } from '@phosphor-icons/react/dist/csr/SkipBack';
import { SkipForwardIcon } from '@phosphor-icons/react/dist/csr/SkipForward';
import { XIcon } from '@phosphor-icons/react/dist/csr/X';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { ISO } from '@/lib/date';
import { put, uid, useSettings } from '@/store/store';
import { cssVars, paperFor } from '@/theme/themes';
import { Bar, Chip, Seg } from '@/ui/kit';
import { Figure, keyAt, Pair, useCalm, useTicker } from './figure';
import { moveOf, type Gear } from './moves';
import { PlayerEnd } from './PlayerEnd';
import { useCues, useWakeLock } from './player-sound';
import { POSES } from './poses';
import { timeline, type Plan } from './workout';

export function WorkoutPlayer({ plan, gear, date, onClose }: { plan: Plan; gear: Gear; date: ISO; onClose: () => void }) {
  const steps = useMemo(() => timeline(plan.items), [plan]);
  const [at, setAt] = useState({ i: 0, t: 0 }); const [paused, setPaused] = useState(false); const [speed, setSpeed] = useState(1);
  const [sound, setSound] = useState(false); const [speech, setSpeech] = useState(false); const [done, setDone] = useState<{ mins: number; id: string }>();
  const active = useRef(0); const dialog = useRef<HTMLDialogElement>(null);
  const s = useSettings(); const calm = useCalm(); const cues = useCues(sound, speech);
  const step = steps[at.i]; const move = moveOf(step.type === 'work' ? step.id : step.next);
  const held = gear === 'none' ? undefined : gear === 'band' ? 'band' : 'dumbbell';
  const running = !paused && !done;
  useWakeLock(running);
  useEffect(() => { const d = dialog.current!; if (!d.open) d.showModal(); }, []);

  const log = useCallback(() => {
    const mins = Math.max(1, Math.round(active.current / 60)); const id = uid();
    put('workouts', { id, date, name: plan.name, mins, kind: plan.kind }); setDone({ mins, id });
  }, [date, plan]);
  const jump = (i: number) => { if (i >= steps.length) log(); else setAt({ i: Math.max(0, i), t: 0 }); };
  const tick = useCallback((dt: number) => { active.current += dt; setAt((a) => ({ i: a.i, t: a.t + dt * speed })); }, [speed]);
  useTicker(running, tick);
  useEffect(() => { if (!done && at.t >= step.secs) jump(at.i + 1); });

  const rep = step.type === 'work' && step.reps ? Math.min(step.reps, Math.floor(at.t / move.pace) + 1) : undefined;
  const left = Math.max(0, Math.ceil(step.secs - at.t));
  // A tick on each repetition, or on the last three seconds of a hold or rest.
  const beat = rep ?? (left <= 3 ? left : 0);
  useEffect(() => { if (beat && running) cues.tick(rep ? 660 : 440); }, [at.i, beat]);
  useEffect(() => { cues.say(step.type === 'work' ? `${move.name}${step.side ? `, ${step.side}` : ''}` : `${step.type === 'rest' ? 'Rest. Next, ' : 'Get ready for '}${move.name}`); }, [at.i, speech]);

  // The player is a dark room whatever the page is set to, so it carries its own dark tokens.
  const dark = useMemo(() => ({ ...cssVars(paperFor(s), true), '--hi': 'color-mix(in srgb, white 16%, transparent)', '--glow': '0 6px 26px -4px color-mix(in srgb, var(--fill) 60%, transparent)', colorScheme: 'dark' }) as CSSProperties, [s]);
  const space = (e: React.KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('button')) return;
    if (e.key === ' ') { e.preventDefault(); setPaused((p) => !p); } else if (e.key === 'ArrowRight') jump(at.i + 1); else if (e.key === 'ArrowLeft') jump(at.i - 1);
  };
  const gone = steps.slice(0, at.i).reduce((a, s) => a + s.secs, 0) + at.t; const total = steps.reduce((a, s) => a + s.secs, 0);
  return (
    <dialog ref={dialog} className="body-player" style={dark} aria-label={`Follow along: ${plan.name}`} onCancel={(e) => { e.preventDefault(); onClose(); }} onKeyDown={space}>
      {done ? <PlayerEnd date={date} plan={plan} mins={done.mins} id={done.id} onClose={onClose} /> : (
        <div className="body-play">
          <header className="stack">
            <div className="row spread"><span className="small quiet fig">Move {step.item + 1} of {plan.items.length}{step.type === 'work' && step.sets > 1 ? `, set ${step.set} of ${step.sets}` : ''}</span>
              <div className="row">{at.i > 0 && <button type="button" className="btn" onClick={log}>Finish and log</button>}<button type="button" className="btn icon bare" aria-label="Close without logging" onClick={onClose}><XIcon size={22} weight="bold" /></button></div></div>
            <Bar value={gone} max={total} label="Workout progress" />
          </header>
          <div className="body-count">
            <div><h2 className="head">{step.type === 'work' ? move.name : step.type === 'rest' ? 'Rest' : 'Get ready'}</h2>
              <p className="quiet">{paused ? 'Paused' : step.type === 'work' ? [step.side, move.cues[at.t % 10 < 5 ? 0 : 1]].filter(Boolean).join('. ') : `Next: ${move.name}${move.needs ? `. You need ${move.needs}` : ''}`}</p></div>
            <p className="head num" role="timer" aria-label={rep ? `Repetition ${rep} of ${(step as { reps: number }).reps}` : `${left} seconds left`}>{rep ?? left}<span className="quiet body-unit fig">{rep ? ` of ${(step as { reps: number }).reps}` : 's'}</span></p>
          </div>
          <div className="body-stage">
            {calm ? <Pair id={move.id} mirror={step.type === 'work' && step.mirror} gear={held} />
              : <Figure id={move.id} mirror={step.type === 'work' && step.mirror} gear={held} u={step.type === 'work' ? at.t / move.pace : keyAt(move.id, POSES[move.id].pair[0])} />}
          </div>
          <div className="body-controls">
            <div className="row">
              <button type="button" className="btn big" disabled={at.i === 0} onClick={() => jump(at.i - 1)}><SkipBackIcon weight="bold" aria-hidden />Back</button>
              <button type="button" className="btn main big" autoFocus onClick={() => setPaused(!paused)}>{paused ? <PlayIcon weight="fill" aria-hidden /> : <PauseIcon weight="fill" aria-hidden />}{paused ? 'Resume' : 'Pause'}</button>
              <button type="button" className="btn big" onClick={() => jump(at.i + 1)}>Skip<SkipForwardIcon weight="bold" aria-hidden /></button>
            </div>
            <div className="row">
              <Seg label="Speed" value={speed} onChange={setSpeed} options={[{ v: 0.75, label: 'Slower' }, { v: 1, label: 'Usual' }, { v: 1.3, label: 'Faster' }]} />
              <Chip on={sound} onClick={() => { cues.unlock(); setSound(!sound); }}>Sound ticks</Chip>
              <Chip on={speech} onClick={() => setSpeech(!speech)}>Spoken names</Chip>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}

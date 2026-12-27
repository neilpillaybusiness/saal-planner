import { ArrowLeftIcon, HourglassIcon, SlidersIcon, TimerIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { today } from '@/lib/date';
import { href } from '@/lib/route';
import { useAll, useLog } from '@/store/store';
import { Block, Field, Num, PageHead, Ring, Seg } from '@/ui/kit';
import { unlock } from './bell';
import { addFocus } from './data';
import { catchUp, setFocus, useFocus } from './focusStore';
import { elapsed, mmss, sitMins } from './sit.logic';
import { useWakeLock } from './useWakeLock';
import './sit.css';

export default function FocusPage() {
  const f = useFocus((s) => s.focus); const tasks = useAll('tasks'); const log = useLog(today(), 'focus');
  const [preset, setPreset] = useState<'25' | '50' | 'custom'>('25');
  const [work, setWork] = useState<number | undefined>(40); const [rest, setRest] = useState<number | undefined>(8);
  const [taskId, setTaskId] = useState(''); const [, redraw] = useState(0);
  useEffect(() => { catchUp(); const t = setInterval(() => { catchUp(); redraw((n) => n + 1); }, 250); return () => clearInterval(t); }, []);
  useWakeLock(!!f && !f.pausedAt);
  const [w, r] = preset === '25' ? [25, 5] : preset === '50' ? [50, 10] : [work ?? 0, rest ?? 0];
  const open = tasks.filter((t) => !t.done && (!t.date || t.date <= today())).sort((a, b) => a.pri - b.pri || a.order - b.order);
  const task = tasks.find((t) => t.id === f?.taskId);
  const length = f ? (f.phase === 'work' ? f.work : f.rest) : w;
  const gone = f ? elapsed(f.startedAt, Date.now(), f.paused, f.pausedAt) : 0;
  const left = mmss(length * 60 - gone); const rounds = log?.rounds ?? 0;
  const start = () => { unlock(); setFocus({ phase: 'work', startedAt: Date.now(), paused: 0, work: Math.min(180, w), rest: Math.min(60, r), taskId: taskId || undefined }); };
  const toggle = () => f && setFocus(f.pausedAt ? { ...f, paused: f.paused + Date.now() - f.pausedAt, pausedAt: undefined } : { ...f, pausedAt: Date.now() });
  const stop = () => { if (f?.phase === 'work') { const n = sitMins(gone); if (n) addFocus(today(), n); } setFocus(null); };
  return <div className="page">
    <PageHead title="Focus" sub="One thing, one timer. Finished rounds are logged for you.">
      <a className="btn" href={href('journal')}><ArrowLeftIcon weight="bold" aria-hidden />Journal</a><a className="btn" href={href('journal', 'sit')}>Sit</a>
    </PageHead>
    <div className="cols wide">
      <Block title={f ? (f.phase === 'work' ? (task?.title ?? 'Working') : 'Break') : 'Ready'} aside={f?.pausedAt ? 'Paused' : undefined} className="focus-card">
        <p className="sr" role="timer">{left} left</p>
        <Ring value={f ? gone / (length * 60) : 0} size={400} width={20} tone={f?.phase === 'break' ? 'fill-3' : 'fill'} label={`${left} left`}>
          <b className="focus-clock head num">{left}</b><span className="fig quiet">{f ? (f.phase === 'work' ? 'of work' : 'of break') : `then ${r} min break`}</span>
        </Ring>
        <div className="row wrap focus-go">
          {f ? <><button type="button" className="btn main big" onClick={toggle}>{f.pausedAt ? 'Resume' : 'Pause'}</button>
            <button type="button" className="btn big" onClick={stop}>{f.phase === 'work' ? 'Stop and log' : 'Skip the break'}</button></>
            : <button type="button" className="btn main big" disabled={!w} onClick={start}>Start {w} minutes</button>}
        </div>
      </Block>
      <div>
      <Block title="Set up">
        <div className="stack">
          <Seg label="Length" value={preset} onChange={setPreset} options={[{ v: '25', label: '25 / 5' }, { v: '50', label: '50 / 10' }, { v: 'custom', label: 'Custom' }]} />
          {preset === 'custom' && <div className="row"><Field label="Work, minutes"><Num value={work} min={1} max={180} step={1} onChange={setWork} /></Field><Field label="Break, minutes"><Num value={rest} min={0} max={60} step={1} onChange={setRest} /></Field></div>}
          <Field label="Task" hint={open.length ? undefined : 'No open tasks for today. The timer works without one.'}>
            <select className="input" value={f ? (f.taskId ?? '') : taskId} disabled={!!f} onChange={(e) => setTaskId(e.target.value)}>
              <option value="">No particular task</option>{open.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select></Field>
          {f && <p className="quiet small">Changes apply to the next timer. You can leave this page and the clock keeps going.</p>}
        </div>
      </Block>
      <Block title="Today" className="focus-today">
        <p><b className="head num">{log?.mins ?? 0}</b> <span className="fig quiet small">min of focus</span></p>
        <div className="focus-rounds">
          <ol aria-hidden>{Array.from({ length: Math.max(4, rounds + 1) }, (_, i) => <li key={i} data-on={i < rounds || undefined} data-now={(i === rounds && f?.phase === 'work') || undefined} />)}</ol>
          <p className="fig quiet tiny">{rounds} {rounds === 1 ? 'round' : 'rounds'} finished</p>
        </div>
      </Block>
      </div>
    </div>
  </div>;
}

import { ClockIcon } from '@phosphor-icons/react/dist/csr/Clock';
import { MinusIcon } from '@phosphor-icons/react/dist/csr/Minus';
import { PlusIcon } from '@phosphor-icons/react/dist/csr/Plus';
import { useId, useState } from 'react';
import { add, inYear, clock, day3, dow, duration, fromHHMM, hhmm, range, type ISO } from '@/lib/date';
import { setLog, useLog, useLogs, useSettings } from '@/store/store';
import { Seg } from '@/ui/kit';
import { Columns } from './Columns';
import { slept, verdict, type Night } from './sleep';
import { moveNight, SleepDial } from './SleepDial';
import './body.css';

const QUALITY = ['Poor', 'Patchy', 'Fine', 'Good', 'Great'];

function Week({ date }: { date: ISO }) {
  const s = useSettings(); const log = useLogs('sleep'); const days = range(add(date, -6), 7).filter(inYear);
  const mins = (d: ISO) => { const n = log.get(d); return n ? slept(n.bed, n.wake) : 0; };
  const nights = days.filter((d) => log.get(d));
  if (!nights.length) return <p className="quiet small">The last 7 nights line up here once you save one.</p>;
  return <Columns days={days} selected={date} target={s.targets.sleep * 60} value={mins} names={days.map((d) => day3(dow(d)).slice(0, 1))}
    label={`Sleep over the last 7 nights, target ${s.targets.sleep} hours. ${nights.map((d) => `${day3(dow(d))} ${duration(mins(d))}`).join(', ')}.`} />;
}

export function SleepEditor({ date, week }: { date: ISO; week?: boolean }) {
  const s = useSettings(); const log = useLog(date, 'sleep'); const [exact, setExact] = useState(false); const id = useId();
  const value: Night = log ?? { bed: s.targets.bed ?? 23 * 60, wake: s.targets.wake ?? 7 * 60 };
  const save = (v: Partial<Night> & { quality?: 1 | 2 | 3 | 4 | 5 }) => setLog(date, 'sleep', { ...value, ...v });
  const mins = slept(value.bed, value.wake);
  return (
    <div className="body-sleep">
      <div className="body-sleep-top">
        <SleepDial value={value} onChange={save} h24={s.h24} draft={!log} target={s.targets.sleep * 60}>
          <p className={`head num body-hrs ${log ? '' : 'quiet'}`}>{Math.floor(mins / 60)}<small>h</small>{mins % 60 > 0 && <span>{String(mins % 60).padStart(2, '0')}</span>}</p>
          <p className="fig tiny quiet">{log ? 'slept' : 'usual times'}</p>
        </SleepDial>
        <div className="body-sleep-side">
          <div aria-live="polite">
            <p className="head body-word">{log ? verdict(mins, s.targets.sleep) : 'Not logged'}</p>
            <p className="fig quiet tiny">target {s.targets.sleep} h</p>
            <p className="fig tiny">{clock(value.bed, s.h24)} to {clock(value.wake, s.h24)}</p>
          </div>
          <div className="row body-tight">
            <button type="button" className="btn icon" aria-label="15 minutes less sleep" disabled={mins <= 30} onClick={() => save(moveNight(value, 'wake', -15))}><MinusIcon weight="bold" /></button>
            <button type="button" className={`btn icon ${log ? 'main' : ''}`} aria-label="15 minutes more sleep" onClick={() => save(moveNight(value, 'wake', 15))}><PlusIcon weight="bold" /></button>
          </div>
          <button type="button" className="btn" aria-expanded={exact} aria-controls={id} onClick={() => setExact(!exact)}><ClockIcon weight="bold" aria-hidden />Exact times</button>
          {!log && <button type="button" className="btn main" onClick={() => save({})}>Save night</button>}
        </div>
      </div>
      {exact && <div className="body-inner body-times" id={id}>
        <label className="body-inline small">Bed <input className="input body-time" type="time" step={300} value={hhmm(value.bed)} onChange={(e) => e.target.value && save({ bed: fromHHMM(e.target.value) })} /></label>
        <label className="body-inline small">Up <input className="input body-time" type="time" step={300} value={hhmm(value.wake)} onChange={(e) => e.target.value && save({ wake: fromHHMM(e.target.value) })} /></label>
      </div>}
      <div className="body-quality">
        <p className="small"><span aria-hidden>How was it?</span> <span className="quiet fig">{log?.quality ? QUALITY[log.quality - 1] : '1 poor, 5 great'}</span></p>
        <Seg label="Sleep quality, 1 to 5" value={log?.quality ?? 0} onChange={(q) => save({ quality: q as 1 | 2 | 3 | 4 | 5 })} options={QUALITY.map((name, i) => ({ v: i + 1, label: i + 1, title: name }))} />
      </div>
      {week && <Week date={date} />}
    </div>
  );
}

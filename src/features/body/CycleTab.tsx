import { HeartIcon } from '@phosphor-icons/react/dist/csr/Heart';
import { SlidersHorizontalIcon } from '@phosphor-icons/react/dist/csr/SlidersHorizontal';
import { diff, long, short, today, type ISO } from '@/lib/date';
import { act, del, patch, put, setSettings, useAll, useSettings } from '@/store/store';
import { Blank, Block, Num } from '@/ui/kit';
import { cycleLength, nextRange, PHASES, phaseOn } from './cycle';
import { PhaseBar } from './CyclePhases';

export function CycleTab({ date }: { date: ISO }) {
  const s = useSettings(); const cycles = useAll('cycles').sort((a, b) => b.start.localeCompare(a.start));
  const cfg = s.cycle!; const info = phaseOn(date, cycles, s); const next = nextRange(cycles, s); const len = cycleLength(cycles, s);
  const open = cycles.find((c) => c.start <= date && !c.end && diff(date, c.start) < 14);
  const started = cycles.some((c) => Math.abs(diff(c.start, date)) < 10);
  return (
    <div className="cols two body-cols">
      <div>
        <Block title="Now">
          <div className="stack">
            {!info ? <Blank>Log the first day of a period, today or an earlier one, and the phase and next expected date appear here.</Blank> : <>
              <div className="body-dayrow"><p className="body-daynum"><span className="head num body-huge">{info.day}</span><span className="fig quiet tiny">day</span></p><p><strong className="body-block">{PHASES[info.phase].name}{info.predicted ? ' (estimate)' : ''}</strong><span className="fig quiet tiny">of about {info.length}</span></p></div>
              <PhaseBar date={date} info={info} cycles={cycles} settings={s} named />
              <p>{PHASES[info.phase].advice}</p>
              {next && <p className="small">{next.to < today() ? <>Next period was due around <strong>{long(next.mid)}</strong>.</> : <>Next period expected between <strong>{long(next.from)}</strong> and <strong>{long(next.to)}</strong>.</>}<span className="quiet body-block">{len.from ? `Average of your last ${len.from} logged ${len.from === 1 ? 'cycle' : 'cycles'}: ${len.length} days.` : `Using ${len.length} days for now, until two periods are logged.`}</span></p>}
            </>}
            <div className="row wrap">
              <button type="button" className={`btn ${started ? '' : 'main'}`} disabled={started} onClick={() => act('Logged period start', () => { put('cycles', { start: date }); })}>Period started {date === today() ? 'today' : short(date)}</button>
              {open && open.start !== date && <button type="button" className="btn" onClick={() => act('Logged period end', () => patch('cycles', open.id, { end: date }))}>Period ended {date === today() ? 'today' : short(date)}</button>}
            </div>
            {started && <p className="quiet tiny">A start is already logged within 10 days of this date.</p>}
            <p className="quiet tiny">Not medical advice or birth control.</p>
          </div>
        </Block>
      </div>
      <div>
        <Block title="Logged periods">
          {!cycles.length ? <Blank>Nothing yet. Pick an earlier day above to fill in past periods.</Blank> : <ul className="lines">{cycles.slice(0, 8).map((c, i) => <li key={c.id}><span className="grow">{long(c.start)}<span className="quiet tiny body-block">{[c.end && `${diff(c.end, c.start) + 1} days of bleeding`, i > 0 && `${diff(cycles[i - 1].start, c.start)} day cycle`].filter(Boolean).join(', ')}</span></span><button type="button" className="btn bare" aria-label={`Delete period starting ${long(c.start)}`} onClick={() => act('Deleted period', () => del('cycles', c.id))}>Delete</button></li>)}</ul>}
        </Block>
        <Block title="Your usual">
          <div className="stack">
            <label className="body-inline small">Cycle length in days <Num className="body-short" value={cfg.length} min={15} max={60} onChange={(n) => n && n >= 15 && n <= 60 && setSettings({ cycle: { ...cfg, length: Math.round(n) } })} /></label>
            <label className="body-inline small">Period length in days <Num className="body-short" value={cfg.period} min={1} max={12} onChange={(n) => n && n <= 12 && setSettings({ cycle: { ...cfg, period: Math.round(n) } })} /></label>
            <p className="small">These dates stay on this device. They are never sent to a sync server.</p>
            <div><button type="button" className="link" onClick={() => act('Cycle tracking turned off', () => setSettings({ cycle: { ...cfg, on: false } }))}>Turn cycle tracking off</button></div>
          </div>
        </Block>
      </div>
    </div>
  );
}

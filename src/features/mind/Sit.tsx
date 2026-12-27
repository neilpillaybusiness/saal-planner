import { ArrowLeftIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { add, today } from '@/lib/date';
import { go, href } from '@/lib/route';
import { useLogs, useSettings } from '@/store/store';
import { Block, Chip, PageHead, Seg, Stepper } from '@/ui/kit';
import { loadBell, ring, saveBell, unlock } from './bell';
import { NEEDS, patternOf, PATTERNS, type Need } from './sit.logic';
import { SitRun } from './SitRun';
import './sit.css';

function loadLast(): { pattern?: string; every?: number } { try { return JSON.parse(localStorage.getItem('saal.sit') ?? '{}'); } catch { return {}; } }

export default function Sit({ autostart }: { autostart?: boolean }) {
  const { targets } = useSettings(); const sits = useLogs('sit');
  const [pattern, setPattern] = useState(() => patternOf(loadLast().pattern ?? 'box').id);
  const [mins, setMins] = useState(() => Math.min(30, Math.max(2, targets.sit)));
  const [every, setEvery] = useState(() => loadLast().every ?? 5);
  const [bell, setBell] = useState(loadBell); const [need, setNeed] = useState<Need>();
  const [running, setRunning] = useState(!!autostart);
  useEffect(() => saveBell(bell), [bell]);
  useEffect(() => { try { localStorage.setItem('saal.sit', JSON.stringify({ pattern, every })); } catch { /* private window */ } }, [pattern, every]);
  const why = NEEDS.find((n) => n.id === need);
  const week = Array.from({ length: 7 }, (_, i) => add(today(), -i)).reduce((n, d) => n + (sits.get(d)?.mins ?? 0), 0);
  const start = () => { unlock(); setRunning(true); };
  return <div className="page">
    <PageHead title="Sit" sub={`${week} minutes in the last 7 days.`}><a className="btn" href={href('journal')}><ArrowLeftIcon weight="bold" aria-hidden />Journal</a><a className="btn" href={href('journal', 'focus')}>Focus timer</a></PageHead>
    <div className="cols two">
      <div>
        <Block title="What do you need?">
          <div className="row wrap">{NEEDS.map((n) => <Chip key={n.id} on={need === n.id} onClick={() => { setNeed(n.id); setPattern(n.pattern); setMins(n.mins); }}>{n.label}</Chip>)}</div>
          {why && <p className="sit-why"><b>{patternOf(why.pattern).name}, {why.mins} minutes.</b> {why.why}</p>}
        </Block>
        <Block title="Pattern">
          <ul className="sit-patterns">{PATTERNS.map((p) => <li key={p.id}><button type="button" aria-pressed={p.id === pattern} onClick={() => { setPattern(p.id); setNeed(undefined); }}><b>{p.name}</b><span className="small">{p.note}</span></button></li>)}</ul>
        </Block>
      </div>
      <div>
        <Block title="Length and bell">
          <div className="stack">
            <div className="sit-mins"><Stepper value={mins} min={2} max={30} label="Minutes" onChange={setMins} show={<span className="sit-mins-n">{mins}</span>} /><span className="fig quiet small">minutes</span></div>
            {pattern === 'silent' && <div className="field"><span>Bell every</span><Seg label="Bell every" value={every} onChange={setEvery} options={[{ v: 0, label: 'End only' }, { v: 1, label: '1 min' }, { v: 2, label: '2 min' }, { v: 5, label: '5 min' }]} /></div>}
            <div className="field"><span>Bell</span><div className="row wrap">
              <Seg label="Bell" value={bell.on ? 'on' : 'off'} onChange={(v) => setBell({ ...bell, on: v === 'on' })} options={[{ v: 'on', label: 'On' }, { v: 'off', label: 'Off' }]} />
              <button type="button" className="btn" disabled={!bell.on} onClick={() => { unlock(); ring(bell.vol); }}>Hear it</button></div></div>
            <label className="field"><span>Volume</span><input className="range" type="range" min={0.05} max={1} step={0.05} value={bell.vol} disabled={!bell.on} onChange={(e) => setBell({ ...bell, vol: Number(e.target.value) })} /></label>
            <button type="button" className="btn main big" onClick={start}>Start {mins} minutes</button>
          </div>
        </Block>
      </div>
    </div>
    {running && <SitRun pattern={patternOf(pattern)} mins={mins} every={every} volume={bell.on ? bell.vol : 0} onClose={() => { setRunning(false); if (autostart) go('journal', 'sit'); }} />}
  </div>;
}

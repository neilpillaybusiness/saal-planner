import { isOn } from '@/lib/sections';
import { useMemo, useState } from 'react';
import { phase, today } from '@/lib/date';
import { go } from '@/lib/route';
import { useAll, useSettings } from '@/store/store';
import { Blank, Block, PageHead } from '@/ui/kit';
import { analyse, MIN_GROUP, OUTCOMES, type Finding, type Waiting } from './patterns.logic';
import { StripPlot } from './StripPlot';
import { YearGrid } from './YearGrid';
import './patterns.css';

export default function Patterns() {
  const logs = useAll('logs'); const checks = useAll('checks'); const workouts = useAll('workouts'); const habits = useAll('habits');
  const s = useSettings(); const { targets, h24 } = s; const [all, setAll] = useState(false);
  const { findings, waiting, compared } = useMemo(() => analyse({ logs, checks, workouts, habits: isOn(s, 'habits') ? habits : [], h24, today: today(), stepTarget: targets.steps, screenLimit: targets.screen ?? 180 }), [logs, checks, workouts, habits, targets, s, h24]);
  const moods = logs.filter((l) => l.kind === 'mood').length;
  const shown = all ? findings : findings.slice(0, 6);
  return <div className="page">
    <PageHead title="Patterns" sub="Plain sums from what you logged. They show what moves together, not what causes what." />
    {!logs.length ? <Blank action={phase() !== 'before' && <button type="button" className="btn main" onClick={() => go('today')}>Log today</button>}>
      Nothing is logged yet. A comparison needs {MIN_GROUP} days on each side, so about {MIN_GROUP * 2} days of mood and sleep is where this starts.
    </Blank> : <>
      <Block title="What moves together" className="pat-moves" aside={compared ? `${compared} checked` : undefined}>
        {findings.length ? <>
          <ul className="pat-list">{shown.map((f) => <Found key={f.key} f={f} />)}</ul>
          {findings.length > 6 && <button type="button" className="btn" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show the strongest 6' : `Show all ${findings.length}`}</button>}
          <p className="quiet small pat-note">Shown only with {MIN_GROUP} or more days on each side and a gap of at least 0.4 standard deviations. With this many comparisons, a few will be chance.</p>
        </> : <Blank>{compared ? `No clear differences yet across ${compared} comparisons. Small gaps are left out on purpose.`
          : moods < MIN_GROUP * 2 ? `At least ${MIN_GROUP * 2 - moods} more days with a mood logged before the first comparison is possible.` : `You have enough mood days, but not yet enough on both sides of any one thing.${waiting.length ? ' See below.' : ''}`}</Blank>}
      </Block>
      <YearGrid>
        {waiting.length > 0 && <Block title="Still collecting" aside="for mood">
          <ul className="lines">{waiting.slice(0, 8).map((w) => <li key={w.factor.id} className="wrap"><b className="grow">{w.factor.name}</b><span className="quiet small">{need(w)}</span></li>)}</ul>
        </Block>}
      </YearGrid>
    </>}
  </div>;
}

function need(w: Waiting) {
  const bit = (n: number, label: string) => (n ? `${n} more “${label}” ${n === 1 ? 'day' : 'days'}` : '');
  return `Needs ${[bit(w.needYes, w.factor.a), bit(w.needNo, w.factor.b)].filter(Boolean).join(' and ')} with mood logged`;
}

function Found({ f }: { f: Finding }) {
  return <li>
    <h3 className="fig quiet">{f.factor.name} and {OUTCOMES[f.outcome].name}</h3>
    <p className="pat-say">{f.sentence}</p>
    <StripPlot f={f} />
  </li>;
}

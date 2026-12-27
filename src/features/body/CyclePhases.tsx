import { add, type ISO } from '@/lib/date';
import type { Cycle, Settings } from '@/store/schema';
import { PHASES, phaseOn, type Phase, type PhaseInfo } from './cycle';

const KEY = ['period', 'follicular', 'ovulation', 'luteal'] as const;

/** This cycle as rounded segments, one per phase, with a marker on the day. Nothing once a period is overdue. */
export function PhaseBar({ date, info, cycles, settings, named }: { date: ISO; info: PhaseInfo; cycles: Cycle[]; settings: Settings; named?: boolean }) {
  if (info.phase === 'due') return null;
  const parts: { p: Phase; n: number }[] = [];
  for (let i = 0; i < info.length; i++) {
    const p = phaseOn(add(date, i - info.day + 1), cycles, settings)!.phase;
    const last = parts[parts.length - 1];
    if (last?.p === p) last.n++; else parts.push({ p, n: 1 });
  }
  return (
    <div>
      <div className="body-phases" role="img" aria-label={`Day ${info.day} of about ${info.length}, ${PHASES[info.phase].name.toLowerCase()}.`}>
        {parts.map((x, i) => <i key={i} className={`ph-${x.p}`} style={{ flexGrow: x.n }} />)}
        <b style={{ left: `${((info.day - 0.5) / info.length) * 100}%` }} />
      </div>
      {named && <ul className="body-key">{KEY.map((p) => <li key={p} className="body-inline"><i className={`ph-${p}`} />{PHASES[p].name}</li>)}</ul>}
    </div>
  );
}

import { useMemo } from 'react';
import type { ISO } from '@/lib/date';
import { useAll, useSettings } from '@/store/store';
import { phaseOn, PHASES, type Phase, type PhaseInfo } from '../body/cycle';

/** Cycle phase for any day, or null when cycle tracking is off or nothing is logged. Read from this device only. */
export function usePhase(): (d: ISO) => PhaseInfo | null {
  const s = useSettings(); const cycles = useAll('cycles');
  return useMemo(() => (s.cycle?.on && cycles.length ? (d: ISO) => phaseOn(d, cycles, s) : () => null), [s, cycles]);
}
const SLOT: Record<Phase, number> = { period: 7, follicular: 3, ovulation: 2, luteal: 6, due: 7 };
/** A strip under the date. Dashed means it is an estimate. */
export function PhaseStrip({ p, word }: { p: PhaseInfo | null; word?: boolean }) {
  return p && <span className={`cal-phase s${SLOT[p.phase]} ${p.predicted ? 'est' : ''}`} title={`${PHASES[p.phase].name}, day ${p.day}${p.predicted ? ' (estimate)' : ''}`}>{word ? PHASES[p.phase].name : <span className="sr">{PHASES[p.phase].name}</span>}</span>;
}

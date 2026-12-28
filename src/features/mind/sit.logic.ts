export interface Phase { cue: 'In' | 'In again' | 'Hold' | 'Out'; secs: number; /** how full the form is when this phase ends, 0 to 1 */ to: number }
export interface Pattern { id: string; name: string; note: string; phases: Phase[] }
const p = (cue: Phase['cue'], secs: number, to: number): Phase => ({ cue, secs, to });

export const PATTERNS: Pattern[] = [
  { id: 'box', name: 'Box 4-4-4-4', note: 'In 4, hold 4, out 4, hold 4', phases: [p('In', 4, 1), p('Hold', 4, 1), p('Out', 4, 0), p('Hold', 4, 0)] },
  { id: '478', name: '4-7-8', note: 'In 4, hold 7, out 8', phases: [p('In', 4, 1), p('Hold', 7, 1), p('Out', 8, 0)] },
  { id: 'exhale', name: 'Long exhale 4-6', note: 'In 4, out 6', phases: [p('In', 4, 1), p('Out', 6, 0)] },
  { id: 'sigh', name: 'Physiological sigh', note: 'Two breaths in through the nose, one long breath out', phases: [p('In', 2, 0.75), p('In again', 1, 1), p('Out', 6, 0)] },
  { id: 'resonance', name: 'Resonance 5.5-5.5', note: 'In 5.5, out 5.5', phases: [p('In', 5.5, 1), p('Out', 5.5, 0)] },
  { id: 'silent', name: 'Silent timer', note: 'No pacing, a bell at intervals', phases: [] },
];
export const patternOf = (id: string) => PATTERNS.find((x) => x.id === id) ?? PATTERNS[0];

export interface Now { index: number; cue: Phase['cue']; /** whole seconds counted so far in this phase, from 1 */ count: number; of: number; level: number; cycle: number }
export function phaseAt(pattern: Pattern, secs: number): Now | null {
  const { phases } = pattern; if (!phases.length) return null;
  const total = phases.reduce((n, f) => n + f.secs, 0); const t = Math.max(0, secs);
  const cycle = Math.floor(t / total); let into = t - cycle * total; let i = 0;
  while (i < phases.length - 1 && into >= phases[i].secs) { into -= phases[i].secs; i++; }
  const f = phases[i]; const from = phases[(i + phases.length - 1) % phases.length].to;
  return { index: i, cue: f.cue, count: Math.min(Math.ceil(f.secs), Math.floor(into) + 1), of: Math.ceil(f.secs), level: from + (f.to - from) * Math.min(1, into / f.secs), cycle };
}

export type Need = 'calm' | 'focus' | 'sleep' | 'wake';
export const NEEDS: { id: Need; label: string; pattern: string; mins: number; why: string }[] = [
  { id: 'calm', label: 'Calm down', pattern: 'sigh', mins: 3, why: 'A long breath out after two short ones in is a quick way to settle, so three minutes is enough.' },
  { id: 'focus', label: 'Focus', pattern: 'box', mins: 5, why: 'Four equal counts give your attention one simple job before the real one.' },
  { id: 'sleep', label: 'Fall asleep', pattern: '478', mins: 5, why: 'The breath out is twice the breath in, which slows things down. If the hold feels hard, use long exhale instead.' },
  { id: 'wake', label: 'Wake up', pattern: 'resonance', mins: 4, why: 'Even breaths with no holds keep you alert without rushing you.' },
];

/** The sit timer runs from 2 to 30 minutes, whatever the daily target says. */
export const sitLength = (mins: number) => Math.min(30, Math.max(2, mins));

export const elapsed = (startedAt: number, now: number, paused = 0, pausedAt?: number) => Math.max(0, ((pausedAt ?? now) - startedAt - paused) / 1000);
export const mmss = (secs: number) => { const s = Math.max(0, Math.ceil(secs)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
/** Minutes worth logging for a sit that ran this long. Under a minute is not logged. */
export const sitMins = (secs: number) => (secs < 55 ? 0 : Math.max(1, Math.round(secs / 60)));

// ---- focus timer ----------------------------------------------------------
export interface Focus { phase: 'work' | 'break'; startedAt: number; paused: number; pausedAt?: number; work: number; rest: number; taskId?: string }
/** Catches a focus timer up to `now`, however long the tab was away. `done` is the end time of a finished work round. */
export function advance(f: Focus | null, now: number): { focus: Focus | null; done?: number } {
  if (!f || f.pausedAt) return { focus: f };
  const end = f.startedAt + f.paused + (f.phase === 'work' ? f.work : f.rest) * 60_000;
  if (now < end) return { focus: f };
  if (f.phase === 'break') return { focus: null };
  const rest: Focus | null = now < end + f.rest * 60_000 ? { ...f, phase: 'break', startedAt: end, paused: 0 } : null;
  return { focus: rest, done: end };
}

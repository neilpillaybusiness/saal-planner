import { useEffect, useState } from 'react';
import { getLog, setLog } from '@/store/store';
import type { ISO } from '@/lib/date';
import type { EveningQ } from './journal.logic';

export interface Prompts { morning: string[]; evening: EveningQ[]; stuck: string[] }
export function usePrompts(): Prompts | 'error' | undefined {
  const [p, set] = useState<Prompts | 'error'>();
  useEffect(() => { let on = true; import('@/data/prompts.json').then((m) => on && set(m.default as unknown as Prompts), () => on && set('error')); return () => { on = false; }; }, []);
  return p;
}

export function saveAnswer(date: ISO, part: 'morning' | 'evening', q: string, a: string) {
  const cur = getLog(date, 'journal')?.[part] ?? {};
  if (!a && !(q in cur)) return;
  setLog(date, 'journal', { [part]: { ...cur, [q]: a } });
}
export function saveFree(date: ISO, free: string) {
  if (!free && !getLog(date, 'journal')?.free) return;
  setLog(date, 'journal', { free });
}
export function addSit(date: ISO, mins: number, kind: string) {
  if (mins > 0) setLog(date, 'sit', { mins: (getLog(date, 'sit')?.mins ?? 0) + mins, kind });
}
export function addFocus(date: ISO, mins: number) {
  const cur = getLog(date, 'focus'); setLog(date, 'focus', { mins: (cur?.mins ?? 0) + mins, rounds: (cur?.rounds ?? 0) + 1 });
}

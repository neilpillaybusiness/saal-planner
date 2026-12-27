import { useMemo, useState } from 'react';
import type { ISO } from '@/lib/date';
import { getLog, useLog, useLogs } from '@/store/store';
import { saveAnswer, type Prompts } from './data';
import { Write } from './draft';
import { answeredIn, choose, eveningTiers, recentlyAnswered, toneFor } from './journal.logic';

/** The day's questions. The list stays put while you type; only "another question" changes it. */
export function Questions({ date, part, n, prompts, rows = 2 }: { date: ISO; part: 'morning' | 'evening'; n: number; prompts: Prompts; rows?: number }) {
  const entries = useLogs('journal'); const tone = toneFor(useLog(date, 'mood')?.mood);
  const entry = useLog(date, 'journal'); const [swapped, setSwapped] = useState<string[]>([]);
  const recent = useMemo(() => recentlyAnswered(entries, date), [entries, date]);
  const list = useMemo(() => {
    const tiers = part === 'morning' ? [prompts.morning] : eveningTiers(prompts.evening, tone);
    return choose(tiers, date, part, n, recent, answeredIn(getLog(date, 'journal')?.[part]), swapped);
  }, [date, part, n, prompts, tone, recent, swapped]);
  return <div className="stack">
    {list.map((q) => {
      const answer = entry?.[part]?.[q] ?? '';
      return <div key={q} className="mind-question">
        <Write label={q} value={answer} rows={rows} onSave={(a) => saveAnswer(date, part, q, a)} />
        {!answer && <button type="button" className="link no-print" onClick={() => setSwapped((s) => [...s, q])}>Another question<span className="sr"> instead of: {q}</span></button>}
      </div>;
    })}
  </div>;
}

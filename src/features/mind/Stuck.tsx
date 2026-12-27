import { useState } from 'react';
import type { ISO } from '@/lib/date';
import { getLog, say } from '@/store/store';
import { Sheet } from '@/ui/kit';
import { saveFree } from './data';
import { shuffle } from './journal.logic';

/** Five small prompts, one at a time. Whatever you type lands in the day's free writing. */
export function Stuck({ date, pool, onClose }: { date: ISO; pool: string[]; onClose: () => void }) {
  const [list] = useState(() => shuffle(pool, `${date}:${Date.now()}`).slice(0, 5));
  const [i, setI] = useState(0); const [answers, setAnswers] = useState<string[]>([]);
  const finish = () => {
    const text = list.map((q, n) => (answers[n]?.trim() ? `${q}\n${answers[n].trim()}` : '')).filter(Boolean).join('\n\n');
    if (text) { const free = getLog(date, 'journal')?.free; saveFree(date, free ? `${free}\n\n${text}` : text); say('Added to free writing'); }
    onClose();
  };
  const last = i === list.length - 1;
  return <Sheet title="Unstick" onClose={finish} onSubmit={() => (last ? finish() : setI(i + 1))} foot={<>
    <button type="button" className="btn" disabled={i === 0} onClick={() => setI(i - 1)}>Back</button>
    <button type="submit" className="btn main">{last ? 'Add to the page' : 'Next prompt'}</button>
  </>}>
    <p className="quiet small">Prompt {i + 1} of {list.length}. A few words are enough, and you can skip any.</p>
    <label className="field"><span className="mind-stuck">{list[i]}</span>
      <textarea key={i} className="input" autoFocus value={answers[i] ?? ''} onChange={(e) => setAnswers((a) => Object.assign([...a], { [i]: e.target.value }))} /></label>
  </Sheet>;
}

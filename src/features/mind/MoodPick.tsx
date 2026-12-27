import { PlusIcon } from '@phosphor-icons/react';
import type { ISO } from '@/lib/date';
import { setLog, useAll, useLog } from '@/store/store';
import { Chip } from '@/ui/kit';
import { ENERGY, MoodMark, MOODS } from './marks';
import './mind.css';

const TAGS = ['calm', 'busy', 'anxious', 'tired', 'social', 'alone', 'unwell', 'outdoors'];
type Level = 1 | 2 | 3 | 4 | 5;

export function MoodPick({ date }: { date: ISO }) {
  const v = useLog(date, 'mood'); const logs = useAll('logs');
  const own = logs.flatMap((l) => (l.kind === 'mood' ? ((l.v as { tags?: string[] }).tags ?? []) : []));
  const on = v?.tags ?? [];
  const rest = [...new Set([...TAGS, ...own])].filter((t) => !on.includes(t));
  const pick = (cur: number | undefined, n: number) => (cur === n ? undefined : (n as Level));
  const toggle = (t: string) => setLog(date, 'mood', { tags: on.includes(t) ? on.filter((x) => x !== t) : [...on, t] });
  return <div className="stack">
    <div role="group" aria-label="Mood">
      <h3 className="mind-sub">Mood</h3>
      <div className="mind-moods">{MOODS.map((name, i) => {
        const chosen = v?.mood === i + 1;
        return <button type="button" key={name} title={name} aria-pressed={chosen} onClick={() => setLog(date, 'mood', { mood: pick(v?.mood, i + 1) })}>
          <MoodMark mood={i + 1} /><span className={chosen ? 'head' : 'sr'}>{name}</span>
        </button>;
      })}</div>
    </div>
    <div role="group" aria-label="Energy">
      <div className="row spread"><h3 className="mind-sub">Energy</h3><p className="head mind-word" aria-hidden>{v?.energy ? ENERGY[v.energy - 1] : ''}</p></div>
      <div className="mind-energy">{ENERGY.map((name, i) => <button type="button" key={name} title={name} aria-label={name} aria-pressed={v?.energy === i + 1} data-on={(v?.energy ?? 0) > i || undefined}
        onClick={() => setLog(date, 'mood', { energy: pick(v?.energy, i + 1) })}><i /></button>)}</div>
    </div>
    <div className="row wrap mind-tags">
      {on.map((t) => <Chip key={t} on onClick={() => toggle(t)}>{t}</Chip>)}
      {rest.length > 0 && <details>
        <summary className="chip"><PlusIcon weight="bold" aria-hidden />Tags</summary>
        <div className="row wrap">{rest.map((t) => <Chip key={t} onClick={() => toggle(t)}>{t}</Chip>)}</div>
      </details>}
    </div>
  </div>;
}

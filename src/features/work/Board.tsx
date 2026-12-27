import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { short, today } from '@/lib/date';
import { act, patch } from '@/store/store';
import type { Content } from '@/store/schema';
import { Seg } from '@/ui/kit';
import { GOALS, STAGES, type Stage } from './work.logic';

function move(c: Content, stage: Stage) {
  if (c.stage === stage) return;
  const name = STAGES.find((s) => s.id === stage)!.name;
  // Something posted happened on a day; without one it cannot count in the balance.
  act(`Moved to ${name}`, () => patch('content', c.id, { stage, ...(stage === 'posted' && !c.date ? { date: today() } : {}) }));
}

export function Board({ items, onOpen }: { items: Content[]; onOpen: (c: Content) => void }) {
  const [show, setShow] = useState<Stage>('idea');
  const [over, setOver] = useState<Stage>();
  const [all, setAll] = useState(false);
  const sorted = (stage: Stage) => items.filter((c) => c.stage === stage).sort((a, b) => (stage === 'posted' ? (b.date ?? '').localeCompare(a.date ?? '') : (a.date ?? '9').localeCompare(b.date ?? '9')) || b.u - a.u);
  return <>
    <div className="work-pick"><Seg label="Column to show" value={show} onChange={setShow} options={STAGES.map((s) => ({ v: s.id, label: `${s.name} ${sorted(s.id).length}` }))} /></div>
    <div className="work-board">{STAGES.map((s, i) => {
      const list = sorted(s.id);
      const shown = s.id === 'posted' && !all ? list.slice(0, 6) : list;
      return <section key={s.id} className={`work-col ${show === s.id ? 'on' : ''} ${over === s.id ? 'over' : ''}`} aria-label={s.name}
        onDragOver={(e) => { e.preventDefault(); setOver(s.id); }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(undefined); }}
        onDrop={(e) => { e.preventDefault(); setOver(undefined); const c = items.find((x) => x.id === e.dataTransfer.getData('text/plain')); if (c) move(c, s.id); }}>
        <h3>{s.name} <span className="fig quiet">{list.length}</span></h3>
        {list.length === 0 && <p className="quiet small work-empty">Nothing in {s.name.toLowerCase()}.</p>}
        <ul>{shown.map((c) => {
          const goal = GOALS.find((g) => g.id === c.goal);
          return <li key={c.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', c.id)}>
            <button type="button" className="work-item" onClick={() => onOpen(c)}>
              <span className="work-title">{c.title}</span>
              <span className="fig quiet tiny work-meta">{goal && <span><i className={`dot work-g-${goal.id}`} />{goal.name}</span>}{c.channel && <span>{c.channel}</span>}{c.date && <span>{short(c.date)}</span>}</span>
              {c.result && <span className="quiet tiny">{c.result}</span>}
            </button>
            <div className="work-moves">
              {i > 0 && <button type="button" className="btn bare icon" aria-label={`Move ${c.title} back to ${STAGES[i - 1].name}`} onClick={() => move(c, STAGES[i - 1].id)}><CaretLeftIcon weight="bold" /></button>}
              {i < STAGES.length - 1 && <button type="button" className="btn bare icon" aria-label={`Move ${c.title} to ${STAGES[i + 1].name}`} onClick={() => move(c, STAGES[i + 1].id)}><CaretRightIcon weight="bold" /></button>}
            </div>
          </li>;
        })}</ul>
        {s.id === 'posted' && list.length > 6 && <button type="button" className="link" onClick={() => setAll(!all)}>{all ? 'Show recent only' : `Show all ${list.length}`}</button>}
      </section>;
    })}</div>
  </>;
}

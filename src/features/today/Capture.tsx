import { useMemo, useState } from 'react';
import { today } from '@/lib/date';
import { go } from '@/lib/route';
import { isOn } from '@/lib/sections';
import { useAi } from '@/ai/config';
import { act, put, useAll, useSettings, useStore } from '@/store/store';
import { Seg, Sheet } from '@/ui/kit';
import { DayBox } from '../day/DayBox';

type Mode = 'day' | 'note' | 'find';
/** One place to add anything, or find anything already in the planner. */
export function Capture({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('day'); const [text, setText] = useState(''); const s = useSettings(); const { config } = useAi();
  const save = () => { const t = text.trim(); if (!t) return; act('Note saved', () => put('notes', { title: t.split('\n')[0].slice(0, 80), body: t, made: Date.now() })); onClose(); };
  return <Sheet title={mode === 'find' ? 'Find' : 'Add'} onClose={onClose} onSubmit={mode === 'note' ? save : undefined} foot={mode === 'note' ? <><span /><button className="btn main" disabled={!text.trim()}>Save note</button></> : undefined}>
    <Seg<Mode> label="What to do" value={mode} onChange={setMode} options={[{ v: 'day', label: 'Anything' }, ...(isOn(s, 'notes') ? [{ v: 'note' as const, label: 'Long note' }] : []), { v: 'find', label: 'Find' }]} />
    {mode === 'day' ? <><DayBox autoFocus onDone={onClose} /><div className="row wrap">{config && <button type="button" className="btn" onClick={() => { go('assistant'); onClose(); }}>Plan it with the assistant</button>}{isOn(s, 'journal') && <><button type="button" className="btn" onClick={() => { go('journal', 'sit'); onClose(); }}>Start a sit</button><button type="button" className="btn" onClick={() => { go('journal', 'focus'); onClose(); }}>Start focus time</button></>}</div></>
      : mode === 'note' ? <textarea key={mode} className="input" autoFocus aria-label="Note" placeholder="Anything you want to keep" value={text} onChange={(e) => setText(e.target.value)} /> : <input key={mode} className="input" autoFocus aria-label="Search your whole planner" placeholder="Search your whole planner" value={text} onChange={(e) => setText(e.target.value)} />}
    {mode === 'find' && <Find q={text} onClose={onClose} />}
  </Sheet>;
}

const SECTION: Record<string, string> = { Note: 'notes', Goal: 'goals', Journal: 'journal', Book: 'library', Map: 'maps', Content: 'work', Client: 'work', Money: 'money' };
function Find({ q, onClose }: { q: string; onClose: () => void }) {
  const s = useSettings();
  const events = useAll('events'); const tasks = useAll('tasks'); const notes = useAll('notes'); const goals = useAll('goals'); const books = useAll('books'); const maps = useAll('maps'); const content = useAll('content'); const deals = useAll('deals'); const tx = useAll('tx'); const logs = useStore((s) => s.data.logs);
  const hits = useMemo(() => {
    const w = q.toLowerCase().split(/\s+/).filter(Boolean); if (!w.length) return []; const ok = (...t: (string | undefined)[]) => { const x = t.join(' ').toLowerCase(); return w.every((k) => x.includes(k)); };
    return [
      ...events.filter((e) => ok(e.title, e.note, e.place)).map((e) => ({ k: e.id, kind: 'Plan', t: e.title, sub: e.date, to: () => go('today', e.date) })), ...tasks.filter((t) => ok(t.title, t.note)).map((t) => ({ k: t.id, kind: 'To-do', t: t.title, sub: t.done ? 'done' : t.date ?? 'someday', to: () => go('today', t.date ?? today()) })),
      ...notes.filter((n) => ok(n.title, n.body)).map((n) => ({ k: n.id, kind: 'Note', t: n.title, sub: '', to: () => go('notes', n.id) })), ...goals.filter((g) => ok(g.title, g.why, ...g.steps.map((s) => s.text))).map((g) => ({ k: g.id, kind: 'Goal', t: g.title, sub: '', to: () => go('goals') })),
      ...Object.values(logs).filter((l) => !l.del && l.kind === 'journal' && ok(JSON.stringify(l.v))).map((l) => ({ k: l.id, kind: 'Journal', t: l.date, sub: '', to: () => go('journal', l.date) })), ...books.filter((b) => ok(b.title, b.author)).map((b) => ({ k: b.id, kind: 'Book', t: b.title, sub: b.author ?? '', to: () => go('library') })),
      ...maps.filter((m) => ok(JSON.stringify(m.root))).map((m) => ({ k: m.id, kind: 'Map', t: m.title, sub: '', to: () => go('maps', m.id) })), ...content.filter((c) => ok(c.title, c.hook, c.body)).map((c) => ({ k: c.id, kind: 'Content', t: c.title, sub: c.channel, to: () => go('work', 'content') })), ...deals.filter((x) => ok(x.name, x.note)).map((x) => ({ k: x.id, kind: 'Client', t: x.name, sub: x.stage, to: () => go('work', 'clients') })), ...tx.filter((x) => x.note && ok(x.note, x.cat)).map((x) => ({ k: x.id, kind: 'Money', t: x.note!, sub: x.date, to: () => go('money') })),
    ].filter((h) => isOn(s, SECTION[h.kind] ?? 'calendar')).slice(0, 40);
  }, [q, events, tasks, notes, goals, books, maps, content, deals, tx, logs, s]);
  if (!q.trim()) return null; if (!hits.length) return <p className="quiet">Nothing matches “{q.trim()}”.</p>;
  return <ul className="lines">{hits.map((h) => <li key={h.kind + h.k}><button type="button" className="row grow" onClick={() => { h.to(); onClose(); }}><span className="quiet small" style={{ width: 64 }}>{h.kind}</span><span className="grow">{h.t}</span><span className="quiet small num">{h.sub}</span></button></li>)}</ul>;
}

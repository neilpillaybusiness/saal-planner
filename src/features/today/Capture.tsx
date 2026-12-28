import { useMemo, useState } from 'react';
import { today } from '@/lib/date';
import { useMoney } from '@/lib/money';
import { go } from '@/lib/route';
import { isOn } from '@/lib/sections';
import { glassML } from '../body/units';
import { act, getLog, put, setLog, useAll, useSettings, useStore } from '@/store/store';
import { Seg, Sheet } from '@/ui/kit';
import { QuickAdd } from '../calendar/QuickAdd';

type Mode = 'plan' | 'spent' | 'ate' | 'note' | 'find';
/** One place to add anything, or find anything already in the planner. Everything stays on the device. */
export function Capture({ onClose }: { onClose: () => void }) {
  const [mode, setMode] = useState<Mode>('plan'); const [text, setText] = useState(''); const d = today(); const s = useSettings(); const cash = useMoney();
  const save = () => {
    const t = text.trim(); if (!t || mode === 'find') return;
    if (mode === 'spent') { const m = t.match(/(\d[\d,]*(?:\.\d+)?)/); if (!m) return; const amount = Number(m[1].replace(/,/g, '')); const note = t.replace(m[0], '').replace(/[₹$€£]|\b(rs|inr|for|on)\b\.?/gi, '').trim(); act(`${cash(amount)} spent`, () => put('tx', { date: d, amount, dir: 'out', cat: guessCat(note), note })); }
    else if (mode === 'ate') { const h = new Date().getHours(); act(`Added ${t}`, () => put('meals', { date: d, name: t, slot: h < 11 ? 'breakfast' : h < 16 ? 'lunch' : h < 18 ? 'snack' : 'dinner', at: h * 60 })); }
    else act('Note saved', () => put('notes', { title: t.split('\n')[0].slice(0, 80), body: t, made: Date.now() }));
    onClose();
  };
  const water = () => { const ml = glassML(s.units); act('One glass of water', () => setLog(d, 'water', { ml: (getLog(d, 'water')?.ml ?? 0) + ml })); onClose(); };
  const hint = { spent: '240 auto to office', ate: 'Dal, rice and salad', note: 'Anything you want to keep', find: 'Search your whole planner', plan: '' }[mode];
  return <Sheet title={mode === 'find' ? 'Find' : 'Add'} onClose={onClose} onSubmit={mode === 'plan' || mode === 'find' ? undefined : save} foot={mode === 'plan' || mode === 'find' ? undefined : <><span /><button className="btn main" disabled={!text.trim() || (mode === 'spent' && !/\d/.test(text))}>{{ spent: 'Add expense', ate: 'Add meal', note: 'Save note' }[mode]}</button></>}>
    <Seg<Mode> label="What to add" value={mode} onChange={setMode} options={[{ v: 'plan', label: 'Plan' }, ...(isOn(s, 'money') ? [{ v: 'spent' as const, label: 'Spent' }] : []), ...(isOn(s, 'body') ? [{ v: 'ate' as const, label: 'Ate' }] : []), ...(isOn(s, 'notes') ? [{ v: 'note' as const, label: 'Note' }] : []), { v: 'find', label: 'Find' }]} />
    {mode === 'plan' ? <><QuickAdd autoFocus big onDone={onClose} /><p className="quiet small">Say it the way you would write it: “dentist tue 11am”, “walk every day 8am”, “Goa 12 to 18 feb”, “buy milk”.</p><div className="row wrap">{isOn(s, 'body') && <button type="button" className="btn" onClick={water}>One glass of water</button>}{isOn(s, 'journal') && <><button type="button" className="btn" onClick={() => { go('journal', 'sit'); onClose(); }}>Start a sit</button><button type="button" className="btn" onClick={() => { go('journal', 'focus'); onClose(); }}>Start focus time</button></>}</div></>
      : mode === 'note' ? <textarea key={mode} className="input" autoFocus aria-label="Note" placeholder={hint} value={text} onChange={(e) => setText(e.target.value)} /> : <input key={mode} className="input" autoFocus aria-label={hint} placeholder={hint} value={text} onChange={(e) => setText(e.target.value)} />}
    {mode === 'find' && <Find q={text} onClose={onClose} />}
  </Sheet>;
}
const CATS: [RegExp, string][] = [[/swiggy|zomato|restaurant|cafe|coffee|chai|lunch out|dinner out|pizza|bar\b/i, 'Eating out'], [/grocer|milk|veg|fruit|kirana|blinkit|zepto|dmart|bread|egg/i, 'Food'], [/auto|uber|ola|cab|petrol|fuel|bus|metro|train|parking|toll/i, 'Transport'], [/doctor|medicine|pharmacy|gym|dentist/i, 'Health'], [/movie|game|concert|netflix|spotify/i, 'Fun'], [/flight|hotel|trip/i, 'Travel'], [/rent\b/i, 'Rent'], [/amazon|clothes|shoes|myntra|shirt/i, 'Shopping'], [/book|course/i, 'Learning'], [/electric|wifi|internet|gas\b|maid|repair/i, 'Home']];
export const guessCat = (note: string) => CATS.find(([r]) => r.test(note))?.[1] ?? 'Other';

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

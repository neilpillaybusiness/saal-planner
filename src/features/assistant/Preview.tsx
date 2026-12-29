import { useState } from 'react';
import type { Item } from '@/ai/guard';
import { confirm, discard, type Message } from '@/ai/session';
import { present } from '@/ai/world';
import { href } from '@/lib/route';
import { useStore } from '@/store/store';

const GROUPS = ['Months', 'Goals', 'Habits', 'Calendar', 'To-dos', 'Moves'] as const;
/** What the assistant wants to add. Everything is ticked; nothing is written until Add is pressed. */
export function Preview({ m, busy }: { m: Extract<Message, { who: 'preview' }>; busy: boolean }) {
  const [off, setOff] = useState<Set<string>>(new Set()); useStore((s) => s.data); const open = m.state === 'open'; const on = m.items.filter((x) => !off.has(x.key)); const flip = (k: string) => { const n = new Set(off); n.has(k) ? n.delete(k) : n.add(k); setOff(n); };
  const still = m.state === 'added' ? m.items.filter((x) => present(x.make)).length : 0; const row = (x: Item) => <span><b>{x.title}</b>{x.lines.map((l, i) => <small key={i} className="as-line">{l}</small>)}{x.why && <small className="quiet">{x.why}</small>}{x.warn.map((w) => <small key={w} className="as-bad">{w}</small>)}</span>;
  if (m.state === 'closed') return <p className="quiet small as-gone">A preview of {m.items.length} {m.items.length === 1 ? 'thing' : 'things'} was here. Nothing from it was added.</p>;
  return <section className="block as-preview" aria-label="Preview"><header><div className="block-t"><h2>{open ? 'Preview' : still ? `Added ${still}` : 'Undone'}</h2></div><div className="aside">{open ? 'Not in your planner yet' : still ? <a className="link" href={href(m.items.some((x) => x.group === 'Calendar') ? 'calendar' : m.items.some((x) => x.group === 'Habits') && !m.items.some((x) => x.group === 'Goals') ? 'habits' : m.items.some((x) => x.group === 'Goals') ? 'goals' : 'calendar')}>See it</a> : 'Nothing from this is in your planner'}</div></header>
    {m.summary && <p className="as-sum">{m.summary}</p>}
    {open && m.notes.length > 0 && <ul className="as-notes">{m.notes.map((n) => <li key={n}>{n}</li>)}</ul>}
    {GROUPS.filter((g) => m.items.some((x) => x.group === g)).map((g) => <div key={g} className="as-group"><h3>{g}</h3><ul>{m.items.filter((x) => x.group === g).map((x) => <li key={x.key}>{open ? <label><input type="checkbox" checked={!off.has(x.key)} onChange={() => flip(x.key)} />{row(x)}</label> : row(x)}</li>)}</ul></div>)}
    {open && m.left.length > 0 && <details className="as-left"><summary>{m.left.length} left out</summary><ul>{m.left.map((x, i) => <li key={i}><b>{x.title}</b> <span className="quiet">{x.why}</span></li>)}</ul></details>}
    {open && <div className="as-foot"><button type="button" className="btn main" disabled={!on.length || busy} onClick={() => confirm(m.id, on.map((x) => x.key))}>Add {on.length === m.items.length ? (on.length === 1 ? 'this' : `all ${on.length}`) : on.length} to my planner</button><button type="button" className="btn bare" disabled={busy} onClick={() => discard(m.id)}>Throw away</button><span className="quiet small">Or say below what to change.</span></div>}</section>;
}

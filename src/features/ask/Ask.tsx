import { ChatCircleIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { allowPage, apply, atPage, closeAsk, dismiss, facts, refusePage, resetAsk, retryAsk, send, stopAsk, useAsk, type Said } from '@/ai/ask';
import { aiName, useAi } from '@/ai/config';
import { href, useRoute } from '@/lib/route';
import { useStore } from '@/store/store';
import { ODD, KINDS } from '@/ai/edits';
import { AskButton } from './AskButton';
import { Say } from './Say';
import '../assistant/assistant.css';
import './ask.css';

/** The AI button on every page, and the panel it opens beside that page. */
export default function Ask() {
  const { config } = useAi(); const route = useRoute(); const at = route.join('/'); const open = useAsk((s) => s.open); const here = config ? facts() : null;
  useEffect(() => { atPage(route); }, [at, !!config]);
  useEffect(() => { document.documentElement.toggleAttribute('data-ask', open && !!here); return () => document.documentElement.removeAttribute('data-ask'); }, [open, !!here]);
  if (!config || route[0] === 'assistant' || route[0] === 'welcome') return null;
  return <>{!(route[0] === 'maps' && route[1]) && !open && <AskButton />}{open && here && <Panel />}</>;
}
function Panel() {
  const { config } = useAi(); const { said, busy, doing, error, asking, seed, key } = useAsk(); useStore((s) => s.data.settings); const p = facts(); const [text, setText] = useState(seed); const box = useRef<HTMLTextAreaElement>(null); const end = useRef<HTMLDivElement>(null);
  useEffect(() => { if (seed) setText(seed); }, [seed]); useEffect(() => { if (!matchMedia('(pointer: coarse)').matches) box.current?.focus({ preventScroll: true }); }, [key]);
  const last = said.at(-1); useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [last?.id, busy, asking, error]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('dialog[open]')) closeAsk(); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, []);
  if (!config || !p) return null; const ai = aiName(config); const go = (t: string) => { setText(''); useAsk.setState({ seed: '' }); void send(t); };
  return <aside className="ask" aria-label={`AI for ${p.name}`}><header><ChatCircleIcon size={20} weight="fill" aria-hidden /><h2>{p.name}</h2>{said.length > 0 && <button type="button" className="btn bare" onClick={() => { resetAsk(); useAsk.setState({ key }); box.current?.focus(); }}>Start again</button>}<button type="button" className="btn icon bare" aria-label="Close" onClick={closeAsk}><XIcon size={20} weight="bold" /></button></header>
    <div className="ask-log" role="log">{p.closed ? <p>{p.closed}</p> : !said.length && asking === undefined && <><p className="ask-hello">Ask about this page, or say what to change. You see every change before it happens.</p><ul className="ask-tries">{p.tries.map((t) => <li key={t}><button type="button" onClick={() => go(t)}>{t}</button></li>)}</ul></>}
      {said.map((m) => (m.who === 'edits' ? <Edits key={m.id} m={m} busy={busy} /> : <div key={m.id} className={`as-m as-${m.who}`}>{m.who === 'you' && <span className="sr">You: </span>}{m.text.split('\n').map((l, i) => <p key={i}>{l}</p>)}</div>))}
      {asking !== undefined && <div className="block ask-may"><p><b>May {ai} read this page?</b></p><p className="small">To help here it is sent {p.reads}, each time you ask. Nothing from your other pages. Your cycle log is never sent.</p><div className="row wrap"><button type="button" className="btn main" autoFocus onClick={allowPage}>Yes, on this page</button><button type="button" className="btn bare" onClick={() => { setText(asking); refusePage(); }}>No</button></div></div>}
      {busy && <p className="as-doing quiet">{doing}<i /><i /><i /></p>}
      {error && <div className="as-error" role="alert"><p>{error.text}</p><div className="row wrap"><button type="button" className="btn" onClick={() => void retryAsk()}>Try again</button>{['key', 'model', 'cap', 'limit'].includes(error.kind) && <a className="btn" href={href('settings', 'assistant')}>Open settings</a>}</div></div>}<div ref={end} /></div>
    {!p.closed && <footer><Say box={box} label={`Ask about ${p.name}, or say what to change`} hint="Ask, or say what to change" busy={busy} value={text} onChange={setText} onSend={go} onStop={stopAsk} /></footer>}</aside>;
}
const DO = { add: 'Add', change: 'Change', remove: 'Remove' };
function Edits({ m, busy }: { m: Extract<Said, { who: 'edits' }>; busy: boolean }) {
  const [off, setOff] = useState<Set<string>>(new Set()); const open = m.state === 'open'; const on = m.edits.filter((e) => !off.has(e.key)); const flip = (k: string) => { const n = new Set(off); n.has(k) ? n.delete(k) : n.add(k); setOff(n); }; const gone = m.edits.some((e) => e.op === 'remove');
  if (m.state === 'closed') return <p className="quiet small as-gone">{m.edits.length} {m.edits.length === 1 ? 'change was' : 'changes were'} offered here and not made.</p>;
  return <section className="block as-preview" aria-label="Changes"><header><div className="block-t"><h3>{open ? (m.edits.length === 1 ? 'One change' : `${m.edits.length} changes`) : 'Done'}</h3></div><div className="aside">{open ? 'Not made yet' : `${m.edits.length} made`}</div></header>{m.summary && <p className="as-sum">{m.summary}</p>}
    <ul className="ask-edits">{m.edits.map((e) => { const row = <span><small className={`ask-op ${e.op}`}>{DO[e.op]} {(KINDS[e.kind] ?? ODD[e.kind]).word}</small><b>{e.title}</b>{e.lines.map((l, i) => <small key={i} className="as-line">{l}</small>)}{e.warn.map((w) => <small key={w} className="as-bad">{w}</small>)}</span>; return <li key={e.key}>{open ? <label><input type="checkbox" checked={!off.has(e.key)} onChange={() => flip(e.key)} />{row}</label> : row}</li>; })}</ul>
    {open && m.left.length > 0 && <details className="as-left"><summary>{m.left.length} left out</summary><ul>{m.left.map((x, i) => <li key={i}><b>{x.title}</b> <span className="quiet">{x.why}</span></li>)}</ul></details>}
    {open && <div className="as-foot"><button type="button" className={`btn main ${gone ? 'ask-care' : ''}`} disabled={!on.length || busy} onClick={() => apply(m.id, on.map((e) => e.key))}>Apply {on.length === m.edits.length ? (on.length === 1 ? 'it' : `all ${on.length}`) : on.length}</button><button type="button" className="btn bare" disabled={busy} onClick={() => dismiss(m.id)}>No thanks</button></div>}</section>;
}

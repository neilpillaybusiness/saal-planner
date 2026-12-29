import { ArrowUpIcon, StopIcon } from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { providerOf, usedToday, useAi } from '@/ai/config';
import { answer, reset, retry, send, stop, useChat, YEAR_ASK, type Message } from '@/ai/session';
import { YEAR } from '@/brand';
import { MONTHS, month, phase, today } from '@/lib/date';
import { href } from '@/lib/route';
import { Block, PageHead } from '@/ui/kit';
import { Connection } from './Connect';
import { Preview } from './Preview';
import './assistant.css';

const SUB = 'It asks a few questions, shows you a preview, and adds nothing until you press Add.';
export default function Assistant() {
  const { config } = useAi(); const { messages, busy, doing, error } = useChat(); const [text, setText] = useState(''); const end = useRef<HTMLDivElement>(null); const box = useRef<HTMLTextAreaElement>(null);
  const last = messages.at(-1); useEffect(() => { if (!last) return; const el = document.getElementById(`as-${last.id}`); el?.scrollIntoView({ block: last.who === 'preview' || last.who === 'ask' ? 'start' : 'nearest', behavior: 'smooth' }); }, [last?.id, last?.who]);
  // A card that was just answered or added takes its buttons with it. Keep the reader's place, without opening the keyboard on a phone.
  const settled = last && (last.who === 'preview' ? last.state : last.who === 'ask' ? !!last.answers : ''); useEffect(() => { if (last && document.activeElement === document.body) document.getElementById(`as-${last.id}`)?.focus({ preventScroll: true }); }, [last?.id, settled, busy]);
  if (!config) return <div className="page as"><PageHead title="Assistant" sub={`Optional. With your own key, Claude, Gemini or ChatGPT can help you plan ${YEAR}. ${SUB}`} /><Block title="Connect one"><Connection /></Block></div>;
  const now = today(); const m = phase() === 'before' ? 0 : Math.min(11, month(now) - 1 + (Number(now.slice(8)) > 20 ? 1 : 0)); const go = (t: string) => { setText(''); void send(t); box.current?.focus(); };
  const starters: [string, string, string][] = [[`Plan my ${YEAR}`, 'Months, goals and a weekly rhythm', YEAR_ASK], [`Plan ${MONTHS[m]}`, 'What to do, and when', `Help me plan ${MONTHS[m]}.`], ['Set a goal', 'From a rough idea to steps with dates', 'I want to set a new goal.'], ['Find time for something', 'Fits it around what is already there', 'Help me find regular time in my week for something.']];
  const used = usedToday(config); const name = config.models.find((x) => x.id === config.model)?.name ?? config.model;
  return <div className="page as"><PageHead title="Assistant" sub={messages.length ? undefined : SUB}>{messages.length > 0 && <button type="button" className="btn" onClick={() => { reset(); box.current?.focus(); }}>New conversation</button>}</PageHead>
    {!messages.length && <ul className="as-start">{starters.map(([t, note, say]) => <li key={t}><button type="button" onClick={() => go(say)}><b>{t}</b><small>{note}</small></button></li>)}</ul>}
    <div className="as-log" role="log" aria-label="Conversation">{messages.map((x) => <div key={x.id} id={`as-${x.id}`} tabIndex={-1} className={`as-m as-${x.who}`}><One m={x} busy={busy} waiting={x === last} /></div>)}
      {busy && <p className="as-doing quiet">{doing}<i /><i /><i /></p>}
      {error && <div className="as-error" role="alert"><p>{error.text}</p><div className="row wrap"><button type="button" className="btn" onClick={() => void retry()}>Try again</button>{(error.kind === 'key' || error.kind === 'model' || error.kind === 'cap' || error.kind === 'limit') && <a className="btn" href={href('settings', 'assistant')}>Open settings</a>}</div></div>}<div ref={end} /></div>
    <form className="as-box" onSubmit={(e) => { e.preventDefault(); if (text.trim() && !busy) go(text); }}><textarea ref={box} className="input" rows={1} maxLength={4000} aria-label="Message to the assistant" placeholder={messages.length ? 'Reply, or say what to change' : 'Add a goal: read twelve books'} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); e.currentTarget.form!.requestSubmit(); } }} />{busy ? <button type="button" className="btn icon" aria-label="Stop" onClick={stop}><StopIcon size={18} weight="fill" /></button> : <button className="btn main icon" aria-label="Send" disabled={!text.trim()}><ArrowUpIcon size={18} weight="bold" /></button>}</form>
    <p className="as-meta quiet tiny">{name.includes(providerOf(config.provider).name) ? name : `${providerOf(config.provider).name}, ${name}`}. {used.n} of {config.cap} requests today. It can be wrong, so read the preview. <a href={href('settings', 'assistant')}>Settings</a></p></div>;
}
function One({ m, busy, waiting }: { m: Message; busy: boolean; waiting: boolean }) {
  if (m.who === 'preview') return <Preview m={m} busy={busy} />; if (m.who === 'ask') return <Ask m={m} live={waiting && !m.answers && !busy} />;
  return <>{m.who === 'you' && <span className="sr">You: </span>}{m.text.split('\n').map((l, i) => <p key={i}>{l}</p>)}</>;
}
/** The assistant's questions, answered by picking or typing. Any of them can be left empty. */
function Ask({ m, live }: { m: Extract<Message, { who: 'ask' }>; live: boolean }) {
  const [picked, setPicked] = useState<string[][]>(() => m.questions.map(() => [])); const [own, setOwn] = useState<string[]>(() => m.questions.map(() => ''));
  if (!live) return <dl className="as-qa">{m.questions.map((q, i) => <div key={i}><dt>{q.question}</dt>{!!m.answers?.length && <dd>{m.answers[i] || 'You decide'}</dd>}</div>)}</dl>;
  const all = m.questions.map((_, i) => [...picked[i], own[i].trim()].filter(Boolean).join(', ')); const some = all.some(Boolean); const set = <T,>(a: T[], i: number, v: T) => a.map((x, k) => (k === i ? v : x));
  return <form className="block as-ask" onSubmit={(e) => { e.preventDefault(); void answer(all); }}>{m.questions.map((q, i) => <fieldset key={i}><legend>{q.question}</legend>{q.options.length > 0 && <div className="row wrap" role={q.many ? 'group' : undefined}>{q.options.map((o) => <button type="button" className="chip" key={o} aria-pressed={picked[i].includes(o)} onClick={() => setPicked(set(picked, i, picked[i].includes(o) ? picked[i].filter((x) => x !== o) : q.many ? [...picked[i], o] : [o]))}>{o}</button>)}</div>}<input className="input" aria-label={`${q.question} In your own words`} placeholder={q.options.length ? 'Or in your own words' : 'Your answer'} value={own[i]} maxLength={500} onChange={(e) => setOwn(set(own, i, e.target.value))} /></fieldset>)}
    <div className="as-foot"><button className="btn main" disabled={!some}>Send answers</button><button type="button" className="btn bare" onClick={() => void answer([])}>You decide</button></div></form>;
}

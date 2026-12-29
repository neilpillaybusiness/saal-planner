import { ArrowUpIcon, MicrophoneIcon, StopIcon } from '@phosphor-icons/react';
import { useRef, useState, type RefObject } from 'react';
import { canListen, useSpeech } from '@/ui/speech';
import './ask.css';

/** The box people type or speak into. Speech lands in the box, so they can read it before it goes. */
export function Say({ label, hint, busy, value, onChange, onSend, onStop, box }: { label: string; hint: string; busy: boolean; value: string; onChange: (v: string) => void; onSend: (v: string) => void; onStop: () => void; box?: RefObject<HTMLTextAreaElement | null> }) {
  const before = useRef(''); const mine = useRef<HTMLTextAreaElement>(null); const ref = box ?? mine; const [told, setTold] = useState(() => localStorage.getItem('saal-spoke') === '1');
  const mic = useSpeech((heard) => onChange([before.current, heard].filter(Boolean).join(' ').slice(0, 4000)));
  const talk = () => { if (mic.on) return mic.stop(); before.current = value.trim(); if (!told) { localStorage.setItem('saal-spoke', '1'); setTold(true); } mic.start(); }; const go = () => { if (!value.trim() || busy) return; mic.stop(); onSend(value); };
  return <div className="say-wrap"><form className="as-box say" onSubmit={(e) => { e.preventDefault(); go(); }}><textarea ref={ref} className="input" rows={1} maxLength={4000} aria-label={label} placeholder={mic.on ? 'Listening' : hint} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); go(); } }} />
    {canListen() && !busy && <button type="button" className={`btn icon say-mic ${mic.on ? 'on' : ''}`} aria-pressed={mic.on} aria-label={mic.on ? 'Stop listening' : 'Speak'} title={mic.on ? 'Stop listening' : 'Speak'} onClick={talk}><MicrophoneIcon size={19} weight={mic.on ? 'fill' : 'bold'} /></button>}
    {busy ? <button type="button" className="btn icon" aria-label="Stop" onClick={onStop}><StopIcon size={18} weight="fill" /></button> : <button className="btn main icon" aria-label="Send" disabled={!value.trim()}><ArrowUpIcon size={18} weight="bold" /></button>}</form>
    {mic.error ? <p className="as-bad small" role="alert">{mic.error}</p> : mic.on && <p className="quiet small" role="status">Listening. Your browser turns speech into words, often with help from the company that makes it.</p>}</div>;
}

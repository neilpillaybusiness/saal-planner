import { useEffect, useRef, useState } from 'react';
/** Turns speech into text with what the browser has built in. Nothing is recorded or kept here. */
interface Heard { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }
interface Recogniser { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: Heard) => void) | null; onerror: ((e: { error: string }) => void) | null; onend: (() => void) | null }
const Engine = (): (new () => Recogniser) | undefined => { const w = window as unknown as Record<string, new () => Recogniser>; return w.SpeechRecognition ?? w.webkitSpeechRecognition; };
export const canListen = () => typeof window !== 'undefined' && !!Engine();
const WHY: Record<string, string> = { 'not-allowed': 'The microphone is blocked. Allow it for this page in your browser, then try again.', 'service-not-allowed': 'This browser does not allow speech here. Use the microphone on your keyboard instead.', 'audio-capture': 'No microphone was found.', network: 'Speech needs a connection.', 'language-not-supported': 'This browser cannot listen in your language.' };
/** `onText` gets everything heard since it started, again and again as it becomes clearer. It stops by itself after a pause. */
export function useSpeech(onText: (heard: string) => void) {
  const [on, setOn] = useState(false); const [error, setError] = useState(''); const now = useRef<Recogniser | null>(null); const quiet = useRef<ReturnType<typeof setTimeout>>(undefined); const tell = useRef(onText); tell.current = onText;
  const stop = () => { clearTimeout(quiet.current); now.current?.stop(); };
  const start = () => {
    const E = Engine(); if (!E || now.current) return; const r = new E(); now.current = r; r.lang = navigator.language || 'en'; r.continuous = true; r.interimResults = true; setError(''); setOn(true);
    const wait = (ms: number) => { clearTimeout(quiet.current); quiet.current = setTimeout(stop, ms); }; wait(9000);
    r.onresult = (e) => { tell.current(Array.from(e.results, (x) => x[0].transcript).join(' ').replace(/\s+/g, ' ').trim()); wait(2600); };
    r.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') setError(WHY[e.error] ?? 'That could not be heard. Try again.'); };
    r.onend = () => { clearTimeout(quiet.current); if (now.current === r) { now.current = null; setOn(false); } };
    try { r.start(); } catch { now.current = null; setOn(false); setError('The microphone is busy. Try again.'); }
  };
  useEffect(() => () => { clearTimeout(quiet.current); const r = now.current; now.current = null; r?.abort(); }, []);
  return { on, error, start, stop };
}

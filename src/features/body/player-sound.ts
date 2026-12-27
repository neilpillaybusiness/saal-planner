import { useEffect, useRef } from 'react';

/** Short WebAudio ticks and optional spoken names. Both stay silent until switched on. */
export function useCues(sound: boolean, speech: boolean) {
  const audio = useRef<AudioContext | null>(null);
  useEffect(() => () => { void audio.current?.close(); window.speechSynthesis?.cancel(); }, []);
  /** Call from a click, so the browser lets audio start. */
  const unlock = () => { audio.current ??= new AudioContext(); void audio.current.resume(); };
  const tick = (freq = 660) => {
    const ctx = audio.current; if (!sound || !ctx) return;
    const osc = ctx.createOscillator(); const gain = ctx.createGain();
    osc.frequency.value = freq; gain.gain.setValueAtTime(0.15, ctx.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain).connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.13);
  };
  const say = (text: string) => { if (!speech || !window.speechSynthesis) return; window.speechSynthesis.cancel(); window.speechSynthesis.speak(new SpeechSynthesisUtterance(text)); };
  return { unlock, tick, say };
}

/** Keeps the screen on while playing, where the browser allows it. */
export function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | undefined; let gone = false;
    const take = () => { if (!document.hidden) navigator.wakeLock.request('screen').then((l) => { if (gone) void l.release(); else lock = l; }, () => {}); };
    take(); document.addEventListener('visibilitychange', take);
    return () => { gone = true; document.removeEventListener('visibilitychange', take); void lock?.release(); };
  }, [on]);
}

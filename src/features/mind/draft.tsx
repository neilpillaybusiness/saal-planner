import { useCallback, useEffect, useRef, useState } from 'react';

/** Text that saves itself shortly after typing stops, on blur, and when it leaves the screen. */
export function useDraft(stored: string, save: (v: string) => void, ms = 600) {
  const [text, setText] = useState(stored);
  const [state, setState] = useState<'idle' | 'typing' | 'saved'>('idle');
  const pending = useRef<string | null>(null);
  const saver = useRef(save); const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  saver.current = save;
  const commit = useCallback(() => {
    clearTimeout(timer.current);
    if (pending.current === null) return;
    saver.current(pending.current); pending.current = null; setState('saved');
  }, []);
  useEffect(() => { if (pending.current === null) setText(stored); }, [stored]);
  useEffect(() => {
    window.addEventListener('pagehide', commit);
    return () => { window.removeEventListener('pagehide', commit); commit(); };
  }, [commit]);
  const change = (v: string) => { setText(v); pending.current = v; setState('typing'); clearTimeout(timer.current); timer.current = setTimeout(commit, ms); };
  return { text, change, commit, state };
}

export function Saved({ state }: { state: 'idle' | 'typing' | 'saved' }) {
  return <span className="mind-saved tiny quiet" role="status">{state === 'saved' ? 'Saved' : state === 'typing' ? 'Saving…' : ''}</span>;
}

/** A labelled, self-saving writing area on ruled paper. */
export function Write({ label, value, onSave, rows = 2, placeholder, hideLabel }: { label: string; value: string; onSave: (v: string) => void; rows?: number; placeholder?: string; hideLabel?: boolean }) {
  const d = useDraft(value, onSave);
  return <label className="mind-write">
    <span className={hideLabel ? 'sr' : 'mind-q'}>{label}</span>
    <textarea className="input" rows={rows} value={d.text} placeholder={placeholder} onChange={(e) => d.change(e.target.value)} onBlur={d.commit} />
    <Saved state={d.state} />
  </label>;
}

import { ArrowUpIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useFlip } from '@/ui/motion';
import { aiName, providerOf, useAi } from '@/ai/config';
import { AiError } from '@/ai/providers';
import { phase, relative, today, type ISO } from '@/lib/date';
import { href } from '@/lib/route';
import { isOn } from '@/lib/sections';
import { useSettings, useStore } from '@/store/store';
import { understand, type Line } from './understand';
import { dayWorld, held, place, show, write } from './write';
import './day.css';

const DRAFT = 'saal-day';
/** What the person decided about a line. Kept by its words, so typing on does not lose it. */
interface Choice { alt?: number; off?: boolean; alone?: string[] }

type LineIdentity = { words: string; id: number };

/** The parser's word key still owns choices. A separate identity owns the
 * rendered row, so typing into an interpretation doesn't remount it.
 * Match unchanged words first, then reuse unmatched slots for edits. */
function useLineIds(lines: Line[]) {
  const committed = useRef<{ rows: LineIdentity[]; next: number }>({ rows: [], next: 0 });
  const identities = useMemo(() => {
    const previous = committed.current;
    const byWords = new Map<string, LineIdentity[]>();
    for (const row of previous.rows) {
      const matches = byWords.get(row.words);
      if (matches) matches.push(row);
      else byWords.set(row.words, [row]);
    }
    const used = new Set<number>();
    const matched = lines.map((line) => {
      const old = byWords.get(line.key)?.shift();
      if (old) used.add(old.id);
      return old;
    });
    const remaining = previous.rows.filter((row) => !used.has(row.id));
    let next = previous.next;
    let slot = 0;
    const rows = lines.map((line, i) => ({
      words: line.key,
      id: matched[i]?.id ?? remaining[slot++]?.id ?? next++,
    }));
    return { rows, next };
  }, [lines]);
  useLayoutEffect(() => { committed.current = identities; }, [identities]);
  return identities.rows;
}
/** One box for everything: plans, changes, and what already happened. Nothing is saved until Add. */
export function DayBox({ date, autoFocus, onDone }: { date?: ISO; autoFocus?: boolean; onDone?: () => void }) {
  const id = useId(); const s = useSettings(); const { config } = useAi(); const data = useStore((x) => x.data); const box = useRef<HTMLTextAreaElement>(null); const now = today(); const day = date && date !== now ? date : undefined;
  const [text, setText] = useState(() => sessionStorage.getItem(DRAFT) ?? ''); const [picks, setPicks] = useState<Record<string, Choice>>({}); const [saved, setSaved] = useState<Line[]>([]); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [before, setBefore] = useState<string>();
  useEffect(() => { text ? sessionStorage.setItem(DRAFT, text) : sessionStorage.removeItem(DRAFT); }, [text]);
  const lines = useMemo(() => (text.trim() ? understand(text, dayWorld(date ?? now)) : []), [text, date, now, data]);
  const identities = useLineIds(lines);
  const output = useRef<HTMLUListElement>(null);
  useFlip(output, [lines, picks, date, now], { interpretations: true, scope: date ?? now });
  const choose = (k: string, c: Choice) => setPicks((p) => ({ ...p, [k]: { ...p[k], ...c } })); const shown = lines.map((l) => { const c = picks[l.key] ?? {}; return { l, c, x: c.alt === undefined ? l : l.alts[c.alt]?.line ?? l }; });
  const ready = shown.filter(({ x, c }) => !c.off && x.kind !== 'skip' && !held(x)); const lost = shown.some(({ x, c }) => !c.off && x.kind === 'skip' && !(x.make.k === 'skip' && x.make.ref));
  const rest = shown.filter(({ l, c }) => l.kind === 'skip' && !c.off && c.alt === undefined && l.alts.some((a) => a.label === 'Journal'));
  // An answer only counts for the words it was asked about: typing on, or adding, drops it.
  const wait = useRef<AbortController | null>(null); const drop = () => { wait.current?.abort(); wait.current = null; setBusy(false); }; useEffect(() => () => wait.current?.abort(), []);
  const ask = async () => { drop(); const mine = new AbortController(); wait.current = mine; setBusy(true); setError(''); try { const { plainLines } = await import('@/ai/tidy'); const got = await plainLines(text, now, mine.signal); if (wait.current !== mine) return; setBefore(text); setPicks({}); setText(got); } catch (e) { if (wait.current === mine) setError(e instanceof AiError ? e.message : 'That did not work. Try again.'); } finally { if (wait.current === mine) { wait.current = null; setBusy(false); } } };
  const type = (v: string) => { drop(); setText(v); setError(''); setSaved([]); if (!v) { setPicks({}); setBefore(undefined); } };
  const save = () => { if (!ready.length) { setError(text.trim() ? 'Nothing here to save yet. Say what and when, such as “dentist fri 4pm”.' : ''); box.current?.focus(); return; } drop(); const alone = new Map(ready.map(({ x, c }) => [x, c.alone ?? []])); const done = ready.map(({ x }) => x); write(done, (l) => l.also.filter((a) => !alone.get(l)!.includes(a.id))); setText(''); setPicks({}); setBefore(undefined); setSaved(done); onDone?.(); if (!onDone) box.current?.focus(); };
  const eg = phase() === 'before' ? ['dentist 12 jan 4pm, buy a bag by 8 jan', 'mum’s birthday 14 march', 'goal: run 10k by june'] : ['gym 7am tomorrow, buy milk', ...(isOn(s, 'body') ? ['slept 11 to 6:30, 2 glasses of water'] : []), ...(isOn(s, 'money') ? ['spent 240 on auto'] : []), 'move dentist to friday 5pm'].slice(0, 3);
  return <form className="day" onSubmit={(e) => { e.preventDefault(); save(); }}><label className="sr" htmlFor={id}>Type your day</label>
    <div className={`day-line ${text.trim() ? 'full' : ''}`}><textarea id={id} ref={box} rows={1} className="input" value={text} autoFocus={autoFocus} maxLength={4000} enterKeyHint="done" autoComplete="off" placeholder={day ? `Add to ${relative(day)}` : 'Type your day'} aria-describedby={`${id}-r`} onChange={(e) => type(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); save(); } }} />
      <button className={`btn ${text.trim() ? 'main' : ''}`} disabled={!!text.trim() && !ready.length}>{ready.length > 1 ? `Add ${ready.length}` : 'Add'}<ArrowUpIcon size={16} weight="bold" aria-hidden /></button></div>
    <div id={`${id}-r`}>{error && <p className="day-bad" role="alert">{error}</p>}
      {shown.length > 0 ? <><ul className="day-out" ref={output} aria-label="What this will do">{shown.map(({ l, c, x }, i) => <Row key={identities[i].id} motionId={identities[i].id} l={l} x={x} c={c} set={(p) => choose(l.key, p)} />)}</ul>
        <div className="day-foot">{before !== undefined && <button type="button" className="link" onClick={() => { setText(before); setBefore(undefined); setPicks({}); }}>Back to my words</button>}{rest.length > 1 && <button type="button" className="btn" onClick={() => setPicks((p) => ({ ...p, ...Object.fromEntries(rest.map(({ l }) => [l.key, { ...p[l.key], alt: l.alts.findIndex((a) => a.label === 'Journal') }])) }))}>Keep the rest in my journal</button>}{config && before === undefined && (lost || text.length > 90) && <><button type="button" className="btn" disabled={busy} onClick={() => void ask()}>{busy ? 'Reading it' : `Let ${aiName(config)} read it`}</button><span className="quiet small">Sends what you typed to {config.provider === 'other' ? aiName(config) : providerOf(config.provider).maker}, and nothing else.</span></>}</div></>
        : saved.length > 0 ? <p className="day-saved" role="status">{saved.length === 1 ? 'Saved' : `Saved ${saved.length}`}: {saved.map((l, i) => <span key={i}>{i > 0 && ', '}<a href={href(...place(l.make))}>{l.title}</a></span>)}</p>
        : !text.trim() && <p className="day-eg quiet small">{phase() === 'before' ? 'Plans, goals and dates, in your own words. Try ' : 'Plans, changes and what you did. Try '}{eg.map((e) => <button type="button" className="link" key={e} onClick={() => { type(e); box.current?.focus(); }}>{e}</button>)}</p>}</div></form>;
}
const AS: Record<string, string> = { 'To do': 'Make it a to-do', Calendar: 'Put it on the calendar', Journal: 'Keep in my journal', Note: 'Keep as a note', 'New habit': 'Make it a habit', Someday: 'No day yet' };
function Row({ motionId, l, x, c, set }: { motionId: number; l: Line; x: Line; c: Choice; set: (c: Choice) => void }) {
  const why = held(x); const off = c.off || x.kind === 'skip'; const loud = !!x.ask || x.kind === 'skip'; const flips = [...(c.alt === undefined ? [] : [{ label: l.kind === 'skip' ? 'Leave out' : AS[l.tag] ?? l.tag, i: undefined as number | undefined }]), ...l.alts.map((a, i) => ({ label: AS[a.label] ?? a.label, i: i as number | undefined })).filter((a) => a.i !== c.alt)];
  return <li data-flip={motionId} data-day-row="" data-understood={x.kind !== 'skip' ? '' : undefined} className={off || why ? 'off' : ''}><span className="day-tag">{x.tag}</span><span className="day-what"><b className={c.off ? 'strike' : ''}>{x.title}</b> {x.bits.filter(Boolean).map((b, i) => <span className="day-bit" key={i}>{b}</span>)}{x.ask && !c.off && <span className="day-ask">{x.ask}</span>}
    {why && !c.off && <span className="day-ask">{why.why}{why.section && <button type="button" className="link" onClick={() => show(why.section!)}>Show it</button>}</span>}
    {!c.off && x.also.map((a) => { const no = c.alone?.includes(a.id); return <label className="day-also" key={a.id}><input type="checkbox" checked={!no} onChange={() => set({ alone: no ? (c.alone ?? []).filter((k) => k !== a.id) : [...(c.alone ?? []), a.id] })} />{a.k === 'tick' ? 'also ticks' : 'also finishes'} {a.title}</label>; })}{!c.off && flips.length > 0 && <span className={`day-flips ${loud ? 'loud' : ''}`}>{flips.map((a) => <button type="button" key={a.label} onClick={() => set({ alt: a.i })}>{a.label}</button>)}</span>}</span>
    <span className="day-do">{(x.kind !== 'skip' || c.off) && <button type="button" className="btn icon bare" aria-label={c.off ? `Put back ${x.title}` : `Leave out ${x.title}`} aria-pressed={!!c.off} onClick={() => set({ off: !c.off })}><XIcon size={15} weight="bold" /></button>}</span></li>;
}

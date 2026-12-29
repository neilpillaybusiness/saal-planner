import { useState } from 'react';
import { forgetAi, guessProvider, PROVIDERS, providerOf, saveAi, usedToday, useAi, type Provider } from '@/ai/config';
import { AiError, checkKey } from '@/ai/providers';
import { Field, Num } from '@/ui/kit';
import './assistant.css';

/** The key being typed. It stays in memory until the provider has accepted it, and is never part of the setup answers. */
export function useConnect() {
  const { config } = useAi(); const [pick, setPick] = useState<Provider | undefined>(config?.provider); const [key, setKey] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [note, setNote] = useState('');
  const type = (v: string) => { setKey(v); setError(''); setNote(''); const g = guessProvider(v); if (g && pick && g !== pick) { setPick(g); setNote(`That is a ${providerOf(g).name} key, so I switched to ${providerOf(g).name}.`); } };
  const choose = (p?: Provider) => { setPick(p); setKey(''); setError(''); setNote(''); };
  /** True when there is a working key, or none is wanted. */
  const check = async (): Promise<boolean> => {
    if (!pick || (config?.provider === pick && !key.trim())) return true; const k = key.trim(); if (!k) { setError(`Paste your ${providerOf(pick).name} key, or choose Not now.`); return false; } if (/[^\x21-\x7e]/.test(k)) { setError('There is a space or an odd character in that key. Copy it again.'); return false; }
    setBusy(true); setError(''); try { const r = await checkKey(pick, k); saveAi({ provider: pick, key: k, ...r }); setKey(''); setNote(''); return true; } catch (e) { setError(e instanceof AiError ? e.message : 'Could not check that key. Try again.'); return false; } finally { setBusy(false); }
  };
  return { config, pick, choose, key, type, busy, error, note, check };
}
type Conn = ReturnType<typeof useConnect>;
const Sent = () => <p className="quiet small as-sent">The key stays in this browser. It is not synced, not in backups, and only ever sent to the company it belongs to. They charge you for what you use, on their own terms.</p>;

function KeyField({ c, own }: { c: Conn; own?: boolean }) {
  const p = c.pick && providerOf(c.pick); if (!p) return null; const on = c.config?.provider === p.id;
  if (on && !c.key) return <div className="as-on"><p><b>{p.name} is connected.</b> <span className="quiet">Using {c.config!.models.find((m) => m.id === c.config!.model)?.name ?? c.config!.model}.</span></p><button type="button" className="btn" onClick={() => { forgetAi(); c.choose(p.id); }}>Remove key</button></div>;
  return <div className="stack"><label className="field"><span>Your {p.name} API key</span><input className="input" type="password" autoComplete="off" spellCheck={false} data-1p-ignore data-lpignore="true" value={c.key} placeholder={p.hint} aria-invalid={!!c.error} aria-describedby="as-key-note" onChange={(e) => c.type(e.target.value)} onKeyDown={(e) => { if (own && e.key === 'Enter') { e.preventDefault(); void c.check(); } }} /></label>
    <div id="as-key-note" aria-live="polite">{c.error && <p className="as-bad small">{c.error}</p>}{c.note && <p className="small">{c.note}</p>}</div>
    <div className="row wrap">{own && <button type="button" className="btn main" disabled={c.busy || !c.key.trim()} onClick={() => void c.check()}>{c.busy ? 'Checking' : 'Connect'}</button>}<a className="link" href={p.url} target="_blank" rel="noreferrer">Get a key from {p.maker}</a></div></div>;
}
/** The question during setup. Saying no is the first option and costs nothing. */
export function AskForKey({ c }: { c: Conn }) {
  return <div className="stack su-narrow"><div className="su-opts" role="radiogroup" aria-label="Which AI">{[{ id: undefined, name: 'Not now', note: 'Everything works without it. You can connect one later in settings.' }, ...PROVIDERS.map((p) => ({ id: p.id, name: p.name, note: `With your own key from ${p.maker}` }))].map((o) => <button type="button" role="radio" key={o.name} aria-checked={c.pick === o.id} className="su-opt" onClick={() => c.choose(o.id)}><b>{o.name}</b><small>{o.note}</small></button>)}</div>
    {c.pick && <><KeyField c={c} /><ul className="su-notes"><li>It asks you questions first, then shows a preview. Nothing goes in your planner until you press Add.</li><li>It can see your calendar, goals, habits and the answers you give here. Never your name, money, body, journal, notes or cycle.</li></ul><Sent /></>}</div>;
}
/** The same thing in settings, with the limits. */
export function Connection() {
  const c = useConnect(); const cfg = c.config; const used = cfg && usedToday(cfg);
  return <div className="as-conn stack"><div className="seg" role="radiogroup" aria-label="Which AI">{PROVIDERS.map((p) => <button type="button" role="radio" key={p.id} aria-checked={c.pick === p.id} onClick={() => c.choose(p.id)}>{p.name}</button>)}</div>
    {c.pick ? <KeyField c={c} own /> : <p className="quiet">Pick the one you have a key for. A ChatGPT, Claude or Gemini subscription is not the same as a key; keys are billed separately.</p>}
    {cfg && c.pick === cfg.provider && <><div className="lk-grid"><Field label="Model" hint="Smaller models are cheaper and quicker. Larger ones plan better."><select className="input" value={cfg.model} onChange={(e) => saveAi({ model: e.target.value })}>{cfg.models.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></Field><Field label="Most requests in a day" hint={`${used!.n} used today${used!.tokens > 999 ? `, about ${Math.round(used!.tokens / 1000)} thousand tokens` : ''}. A year plan takes about four to eight.`}><Num value={cfg.cap} min={1} max={500} step={1} onChange={(v) => v && v >= 1 && saveAi({ cap: Math.min(500, Math.round(v)) })} /></Field></div>
      <fieldset className="field"><legend>What it may see</legend>{([['calendar', 'Calendar and to-dos', 'Events from calendars you subscribe to are only shown as “Busy”'], ['goals', 'Goals', ''], ['habits', 'Habits', '']] as const).map(([k, name, note]) => <label className="row as-share" key={k}><input type="checkbox" checked={cfg.share[k]} onChange={(e) => saveAi({ share: { ...cfg.share, [k]: e.target.checked } })} /><span>{name}{note && <small className="quiet">{note}</small>}</span></label>)}</fieldset><p className="quiet small as-sent">It always gets your setup answers about time and what matters, and each month’s line. It never gets your name, money, body logs, journal, notes or cycle.</p></>}
    <Sent /></div>;
}

import { ArrowLeftIcon, BarbellIcon, BriefcaseIcon, FlagIcon, ForkKnifeIcon, MegaphoneIcon, MoonIcon, WalletIcon, type Icon } from '@phosphor-icons/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { clock, fromHHMM, hhmm, relative, toISO } from '@/lib/date';
import { go, href, useRoute } from '@/lib/route';
import { PLANS, planOf } from '@/plans';
import { visible, type Add, type Answers, type Domain, type PlanDef, type Question } from '@/plans/types';
import { applyPlan, describeAdd, useCtx } from '@/plans/use';
import { patch, put, useOne, useSettings } from '@/store/store';
import { Block, Num, PageHead } from '@/ui/kit';
import './plans.css';

const ICON: Record<Domain, Icon> = { goal: FlagIcon, fitness: BarbellIcon, food: ForkKnifeIcon, sleep: MoonIcon, money: WalletIcon, business: BriefcaseIcon, content: MegaphoneIcon };
const draftKey = (d: string) => `saal-draft-${d}`;
export default function Plans() {
  const [, domain, view] = useRoute(); const def = domain ? planOf(domain as Domain) : undefined; if (!def) return <Index />; return <Runner key={def.domain} def={def} edit={view === 'edit'} />;
}

function Index() {
  return <div className="page"><PageHead title="Plan finder" sub="Answer a few plain questions and get a plan worked out with sums and rules you can see. No AI is involved, and nothing you type is sent to anyone else." />
    <ul className="pf-list">{PLANS.map((p) => <Row key={p.domain} p={p} />)}</ul></div>;
}
function Row({ p }: { p: PlanDef }) {
  const saved = useOne('plans', p.domain);
  const I = ICON[p.domain]; return <li><a href={href('plans', p.domain)} className={`block pf-row ${p.domain === 'goal' ? 'lit' : ''}`}><span className="pf-top"><I size={26} aria-hidden /><span className="fig quiet small">{saved ? `Yours, ${relative(toISO(new Date(saved.made)), toISO(new Date())).toLowerCase()}` : `About ${p.minutes} min`}</span></span><span><span className="head pf-name">{p.name}</span><span className="pf-promise">{p.promise}</span></span></a></li>;
}

function Runner({ def, edit }: { def: PlanDef; edit: boolean }) {
  const ctx = useCtx(); const saved = useOne('plans', def.domain);
  const [a, setA] = useState<Answers>(() => { try { const d = sessionStorage.getItem(draftKey(def.domain)); if (d) return JSON.parse(d); } catch { /* ignore */ } if (saved) return saved.answers as Answers; return Object.fromEntries(def.questions.map((q) => [q.id, q.preset?.(ctx)]).filter(([, v]) => v !== undefined)); });
  const [i, setI] = useState(0); const [asking, setAsking] = useState(!saved || edit); const qs = visible(def.questions, a); const at = Math.min(i, qs.length - 1); const q = qs[at]; const box = useRef<HTMLFormElement>(null);
  useEffect(() => { if (asking) { sessionStorage.setItem(draftKey(def.domain), JSON.stringify(a)); } }, [a, asking, def.domain]);
  useEffect(() => { if (asking) box.current?.querySelector<HTMLElement>('legend')?.focus({ preventScroll: true }); }, [at, asking]);
  const answered = (x: Question) => { const v = a[x.id]; return x.optional || (Array.isArray(v) ? v.length > 0 : v !== undefined && v !== ''); };
  const inRange = (x: Question) => { const v = a[x.id]; return x.kind !== 'num' || v === undefined || (typeof v === 'number' && v >= (x.min ?? -Infinity) && v <= (x.max ?? Infinity)); }; const ok = answered(q) && inRange(q);
  const clean = (x: Answers) => Object.fromEntries(visible(def.questions, x).map((k) => [k.id, x[k.id]]).filter(([, v]) => v !== undefined && v !== '')) as Answers;
  const done = () => { put('plans', { id: def.domain, domain: def.domain, answers: clean(a), pick: 0, made: Date.now() }); sessionStorage.removeItem(draftKey(def.domain)); setAsking(false); window.scrollTo(0, 0); };
  const next = () => { if (!ok) return; at === qs.length - 1 ? done() : setI(at + 1); };
  if (!asking && saved) return <Result def={def} answers={saved.answers as Answers} pick={saved.pick} onRedo={() => { let from = saved.answers as Answers; try { const d = sessionStorage.getItem(draftKey(def.domain)); if (d) from = JSON.parse(d) as Answers; } catch { /* use the saved answers */ } setA(from); setI(0); setAsking(true); }} />;
  return <div className="page pf-ask"><a className="link pf-back" href={href('plans')}><ArrowLeftIcon weight="bold" aria-hidden /> All plans</a>
    <div className="pf-steps" role="progressbar" aria-label="Questions answered" aria-valuemin={0} aria-valuemax={qs.length} aria-valuenow={at}>{qs.map((x, k) => <i key={x.id} className={k < at ? 'was' : k === at ? 'is' : ''} />)}</div>
    <form ref={box} noValidate onSubmit={(e) => { e.preventDefault(); next(); }}><fieldset key={q.id} className="pf-q"><legend tabIndex={-1} className="head">{q.ask}</legend>{q.help && <p className="quiet">{q.help}</p>}
      <Input q={q} v={a[q.id]} h24={ctx.settings.h24} set={(v, auto) => { const nextA = { ...a, [q.id]: v }; setA(nextA); if (auto) { const list = visible(def.questions, nextA); if (at < list.length - 1) setTimeout(() => setI(at + 1), 160); } }} />
      {!inRange(q) && <p role="alert" className="pf-bad">Use a number from {q.min?.toLocaleString() ?? 0} to {q.max?.toLocaleString()}.</p>}</fieldset>
      <div className="row pf-nav"><button type="button" className="btn big" disabled={at === 0} onClick={() => setI(at - 1)}>Back</button><button className="btn big main" disabled={!ok}>{at === qs.length - 1 ? 'Work out my plan' : q.optional && !(a[q.id] ?? '') ? 'Skip' : 'Next'}</button><span className="quiet small num">Question {at + 1} of {qs.length}</span></div></form></div>;
}
function Input({ q, v, set, h24 }: { q: Question; v: Answers[string]; set: (v: Answers[string], auto?: boolean) => void; h24: boolean }) {
  if (q.kind === 'num') return <div className="row pf-num"><Num aria-label={q.ask} value={v as number | undefined} min={q.min} max={q.max} step={q.step ?? 'any'} placeholder={q.placeholder} onChange={(n) => set(n)} />{q.unit && <b>{q.unit}</b>}</div>;
  if (q.kind === 'time') { const m = typeof v === 'number' ? v : undefined; return <div className="row pf-num"><input className="input num" type="time" aria-label={q.ask} value={m === undefined ? '' : hhmm(m)} onChange={(e) => set(e.target.value ? fromHHMM(e.target.value) : undefined)} />{m !== undefined && <span className="quiet">{clock(m, h24)}</span>}</div>; }
  const many = q.kind === 'many'; const cur = many ? ((v as string[] | undefined) ?? []) : [];
  return <div className="pf-opts" role={many ? 'group' : 'radiogroup'} aria-label={q.ask}>{q.options?.map((o) => { const on = many ? cur.includes(o.v) : v === o.v; const pick = () => { if (!many) return set(o.v, true); const none = o.v === 'none'; set(on ? cur.filter((x) => x !== o.v) : none ? ['none'] : [...cur.filter((x) => x !== 'none'), o.v]); }; return <button type="button" key={o.v} role={many ? 'checkbox' : 'radio'} aria-checked={on} className="pf-opt" onClick={pick}><i className={many ? 'sq' : ''} /><span><b>{o.label}</b>{o.note && <small>{o.note}</small>}</span></button>; })}</div>;
}

function Result({ def, answers, pick, onRedo }: { def: PlanDef; answers: Answers; pick: number; onRedo: () => void }) {
  const saved_ = useOne('plans', def.domain); const ctx = useCtx(); const s = useSettings(); const r = useMemo(() => { try { return def.build(answers, ctx); } catch (e) { console.error(e); return null; } }, [def, answers, ctx]);
  const o = r?.options[Math.min(pick, r.options.length - 1)]; const adds = o?.moves.map((m, i) => ({ i, add: m.add })).filter((x): x is { i: number; add: Add } => !!x.add) ?? []; const [off, setOff] = useState<Set<number>>(new Set()); useEffect(() => setOff(new Set()), [pick]);
  if (!r || !o) return <div className="page"><PageHead title={def.name} sub="Those answers could not be worked out." /><button type="button" className="btn main" onClick={onRedo}>Go through the questions again</button></div>;
  const applied = saved_?.added?.[o.id];
  const chosen = adds.filter((x) => !off.has(x.i));
  return <div className={`page pf-res`}><a className="link pf-back" href={href('plans')}><ArrowLeftIcon weight="bold" aria-hidden /> All plans</a>
    <PageHead title={o.name} sub={o.summary}><button type="button" className="btn" onClick={onRedo}>Change my answers</button></PageHead>
    <div className="pf-alts" role="radiogroup" aria-label="Versions of this plan">{r.options.map((x, i) => <button type="button" key={x.id} role="radio" aria-checked={i === pick} onClick={() => patch('plans', def.domain, { pick: i })}><b>{x.name}</b><small>{x.fits}</small><span className="num small">{Math.round(x.score)}% fit{i === 0 ? ', closest to your answers' : ''}</span></button>)}</div>
    <div className="cols wide"><div>
      <Block title="What to do" aside={adds.length > 0 && 'Untick what you do not want'}><ol className="pf-moves">{o.moves.map((m, i) => <li key={i}>{m.add ? <input type="checkbox" aria-label={`Add “${m.title}” to my planner`} checked={!off.has(i)} onChange={() => { const n = new Set(off); n.has(i) ? n.delete(i) : n.add(i); setOff(n); }} /> : <span />}<div><h3>{m.title}</h3><p>{m.detail}</p>{m.because && <p className="quiet small">{m.because}</p>}</div>{m.add && <span className="quiet small pf-kind">{describeAdd(m.add)}</span>}</li>)}</ol>
        {adds.length > 0 && <div className="pf-apply"><button type="button" className="btn big main" disabled={!chosen.length} onClick={() => { applyPlan(o.name, chosen.map((x) => x.add), s); patch('plans', def.domain, { added: { ...saved_?.added, [o.id]: Date.now() } }); go('today'); }}>Put {chosen.length === 1 ? 'this' : `these ${chosen.length}`} in my planner</button>{applied && <span className="quiet small">Added {relative(toISO(new Date(applied)), toISO(new Date())).toLowerCase()}. Doing it again skips habits and goals you already have.</span>}</div>}</Block>
      {o.stages && o.stages.length > 0 && <Block title="How it goes"><ol className="pf-stages">{o.stages.map((x, i) => <li key={i}><b>{x.when}</b><span>{x.what}</span></li>)}</ol></Block>}</div>
      <div><Block title="The numbers"><dl className="pf-figs">{o.figures.map((f) => <div key={f.label}><dt>{f.label}</dt><dd className="head num">{f.value}</dd><dd className="quiet small num">{f.how}</dd></div>)}</dl></Block>
        {r.care.length > 0 && <Block title="Before you start"><ul className="pf-care">{r.care.map((c) => <li key={c}>{c}</li>)}</ul></Block>}</div></div></div>;
}

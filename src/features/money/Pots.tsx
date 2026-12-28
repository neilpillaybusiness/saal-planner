import { PlusIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { FIRST, inYear, LAST, MONTHS, month, short, today } from '@/lib/date';
import { useMoney } from '@/lib/money';
import { act, del, put, useAll } from '@/store/store';
import type { Pot, Slot } from '@/store/schema';
import { Blank, Block, Field, Num, Ring, Sheet } from '@/ui/kit';
import { potPlan, r2, total } from './money.logic';
import { movePot } from './ops';

export function Pots() {
  const pots = useAll('pots');
  const f = useMoney();
  const [edit, setEdit] = useState<Pot | 'new' | null>(null);
  const add = <button type="button" className="btn main" onClick={() => setEdit('new')}><PlusIcon weight="bold" aria-hidden />Add pot</button>;
  return <>
    {pots.length ? <>
      <div className="money-bar"><p className="quiet">{f(total(pots.map((p) => p.saved)))} of {f(total(pots.map((p) => p.target)))} set aside.</p>{add}</div>
      <div className="money-pots">{pots.map((p) => <PotBlock key={p.id} pot={p} onEdit={() => setEdit(p)} />)}</div>
    </> : <Block title="Pots"><Blank action={add}>A pot is something you are saving for: a trip, a deposit, a rainy month. Give it a target and it works out what to put by each month.</Blank></Block>}
    {edit && <PotSheet pot={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
  </>;
}

function PotBlock({ pot, onEdit }: { pot: Pot; onEdit: () => void }) {
  const tx = useAll('tx');
  const f = useMoney();
  const [amount, setAmount] = useState<number>();
  const date = today();
  const plan = potPlan(pot, tx, date);
  const share = pot.target > 0 ? Math.min(1, pot.saved / pot.target) : 0;
  const move = (sign: 1 | -1) => { if (amount && amount > 0) { movePot(pot, sign * amount, date); setAmount(undefined); } };
  return <Block bare title={pot.name} className="money-pot">
    <header className="money-pot-head"><h2><i className={`dot s${pot.slot}`} aria-hidden />{pot.name}</h2><button type="button" className="link" onClick={onEdit}>Edit<span className="sr"> {pot.name}</span></button></header>
    <div className="money-pot-top">
      <Ring value={share} size={132} width={13} label={`${pot.name}: ${(share >= 1 ? 100 : Math.min(99, Math.round(share * 100)))}% saved`}><b className="head num money-pc">{(share >= 1 ? 100 : Math.min(99, Math.round(share * 100)))}<small>%</small></b><span className="fig quiet tiny">saved</span></Ring>
      <p><span className="head num money-big">{f(pot.saved)}</span><span className="fig quiet small">of {f(pot.target)}</span></p>
    </div>
    {plan.left <= 0 ? <p className="money-work">Target reached.</p> : <ul className="money-work">
      {plan.needed !== null && <li>{plan.late
        ? `The date passed on ${short(pot.due!)} with ${f(plan.left)} to go.`
        : <><strong>{f(plan.needed)} a month</strong> gets you there by {MONTHS[month(pot.due!) - 1]}. {plan.movedThisMonth > 0 ? `${f(plan.movedThisMonth)} moved this month.` : ''}</>}</li>}
      <li className="quiet small">{plan.arrives ? `At your pace of ${f(plan.pace)} a month, you arrive ${inYear(plan.arrives) ? `around ${MONTHS[month(plan.arrives) - 1]}` : 'after this year ends'}.` : `${f(plan.left)} to go. Add money here and a likely arrival month appears.`}</li>
    </ul>}
    <form className="money-move" onSubmit={(e) => { e.preventDefault(); move(1); }}>
      <label><span className="sr">Amount for {pot.name}</span><Num value={amount} onChange={setAmount} min={0} placeholder="Amount" /></label>
      <button type="submit" className="btn main" disabled={!amount}>Add money</button>
      <button type="button" className="btn" disabled={!amount || pot.saved <= 0} onClick={() => move(-1)}>Take out</button>
    </form>
  </Block>;
}

function PotSheet({ pot, onClose }: { pot?: Pot; onClose: () => void }) {
  const count = useAll('pots').length;
  const [name, setName] = useState(pot?.name ?? '');
  const [target, setTarget] = useState(pot?.target);
  const [saved, setSaved] = useState(pot?.saved);
  const [due, setDue] = useState(pot?.due ?? '');
  const [slot, setSlot] = useState<Slot>(pot?.slot ?? (((count % 8) + 1) as Slot));
  const [err, setErr] = useState('');
  const save = () => {
    if (!name.trim()) return setErr('Name what you are saving for.');
    if (!target || target <= 0) return setErr('Type a target above zero.');
    put('pots', { id: pot?.id, name: name.trim(), target: r2(target), saved: r2(Math.max(0, saved ?? 0)), due: due || undefined, slot });
    onClose();
  };
  return <Sheet title={pot ? 'Edit pot' : 'Add pot'} onClose={onClose} onSubmit={save}
    foot={<>{pot ? <button type="button" className="btn danger" onClick={() => { act(`Deleted ${pot.name}`, () => del('pots', pot.id)); onClose(); }}>Delete</button> : <span />}<button type="submit" className="btn main">{pot ? 'Save changes' : 'Add pot'}</button></>}>
    <Field label="Saving for"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
    <Field label="Target"><Num value={target} onChange={setTarget} min={0} /></Field>
    <Field label="Already saved" hint="Money you had before starting. It does not go in the ledger."><Num value={saved} onChange={setSaved} min={0} /></Field>
    <Field label="Needed by (optional)"><input className="input" type="date" min={FIRST} max={LAST} value={due} onChange={(e) => setDue(e.target.value)} /></Field>
    <div className="row wrap" role="group" aria-label="Colour">{([1, 2, 3, 4, 5, 6, 7, 8] as Slot[]).map((s) => <button type="button" key={s} className={`money-swatch s${s}`} aria-label={`Colour ${s}`} aria-pressed={s === slot} onClick={() => setSlot(s)} />)}</div>
    {err && <p className="money-err" role="alert">{err}</p>}
  </Sheet>;
}

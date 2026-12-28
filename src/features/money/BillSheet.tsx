import { useState } from 'react';
import { clampDay, dom, FIRST, LAST, today } from '@/lib/date';
import { act, del, put } from '@/store/store';
import type { Bill } from '@/store/schema';
import { Field, Num, Seg, Sheet } from '@/ui/kit';
import { CatInput, useCats } from './CatPick';
import { r2, ym } from './money.logic';

export function BillSheet({ bill, onClose }: { bill?: Bill; onClose: () => void }) {
  const [name, setName] = useState(bill?.name ?? '');
  const [amount, setAmount] = useState(bill?.amount);
  const [day, setDay] = useState<number | undefined>(bill?.day ?? dom(today()));
  const [every, setEvery] = useState<Bill['every']>(bill?.every ?? 'month');
  const [from, setFrom] = useState(ym(bill?.from ?? today()));
  const [cat, setCat] = useState(bill?.cat ?? 'Subscriptions');
  const [err, setErr] = useState('');
  const cats = useCats('out');
  const save = () => {
    if (!name.trim()) return setErr('Give the bill a name.');
    if (!amount || amount <= 0) return setErr('Type an amount above zero.');
    if (!day || day < 1 || day > 31) return setErr('The day of the month is a number from 1 to 31.');
    put('bills', { ...bill, name: name.trim(), amount: r2(amount), day: Math.round(day), every, from: clampDay(`${/^\d{4}-\d{2}$/.test(from) ? from : ym(today())}-01`), cat: cat.trim() || 'Other' });
    onClose();
  };
  return <Sheet title={bill ? 'Edit bill' : 'Add bill'} onClose={onClose} onSubmit={save}
    foot={<>{bill ? <button type="button" className="btn danger" onClick={() => { act(`Deleted ${bill.name}`, () => del('bills', bill.id)); onClose(); }}>Delete</button> : <span />}<button type="submit" className="btn main">{bill ? 'Save changes' : 'Add bill'}</button></>}>
    <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Rent, broadband, SIP" /></Field>
    <Field label="Amount"><Num value={amount} onChange={setAmount} min={0} /></Field>
    <Seg label="How often" value={every} onChange={setEvery} options={[{ v: 'month', label: 'Monthly' }, { v: 'quarter', label: 'Quarterly' }, { v: 'year', label: 'Yearly' }]} />
    <Field label="Day of the month it is due" hint="31 lands on the last day in shorter months."><Num value={day} onChange={setDay} min={1} max={31} step={1} /></Field>
    <Field label={every === 'month' ? 'Starting from' : 'A month it falls due'}><input className="input" type="month" min={ym(FIRST)} max={ym(LAST)} value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
    <Field label="Category"><CatInput id="money-bill-cats" value={cat} onChange={setCat} options={cats} /></Field>
    {err && <p className="money-err" role="alert">{err}</p>}
  </Sheet>;
}

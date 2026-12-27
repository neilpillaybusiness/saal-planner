import { useState } from 'react';
import { FIRST, LAST, today, type ISO } from '@/lib/date';
import type { Tx } from '@/store/schema';
import { Chip, Field, Num, Seg, Sheet } from '@/ui/kit';
import { CatInput, catSlot, useCats } from './CatPick';
import { r2 } from './money.logic';
import { removeTx, saveTx } from './ops';

export function TxSheet({ tx, date, onClose }: { tx?: Tx; date?: ISO; onClose: () => void }) {
  const [dir, setDir] = useState<'in' | 'out'>(tx?.dir ?? 'out');
  const [amount, setAmount] = useState(tx?.amount);
  const [cat, setCat] = useState(tx?.cat ?? '');
  const [day, setDay] = useState(tx?.date ?? date ?? today());
  const [note, setNote] = useState(tx?.note ?? '');
  const [err, setErr] = useState('');
  const cats = useCats(dir);
  const save = () => {
    if (!amount || amount <= 0) return setErr('Type an amount above zero.');
    if (!day) return setErr('Pick the date.');
    saveTx(tx, { date: day, amount: r2(amount), dir, cat: cat.trim() || 'Other', note: note.trim() || undefined });
    onClose();
  };
  const remove = () => { removeTx(tx!); onClose(); };
  const fixed = tx?.cat === 'Savings';
  return <Sheet title={tx ? 'Edit entry' : dir === 'out' ? 'Add expense' : 'Add income'} onClose={onClose} onSubmit={save}
    foot={<>{tx ? <button type="button" className="btn danger" onClick={remove}>Delete</button> : <span />}<button type="submit" className="btn main">{tx ? 'Save changes' : dir === 'out' ? 'Add expense' : 'Add income'}</button></>}>
    {!fixed && <Seg label="Money in or out" value={dir} onChange={(v) => { setDir(v); setCat(''); }} options={[{ v: 'out', label: 'Spent' }, { v: 'in', label: 'Received' }]} />}
    <Field label="Amount"><Num value={amount} onChange={(v) => { setAmount(v); setErr(''); }} min={0} /></Field>
    {err && <p className="money-err" role="alert">{err}</p>}
    {fixed ? <p className="quiet small">This line belongs to a pot. Changing or deleting it changes what the pot has saved.</p> : <>
      <div className="row wrap" role="group" aria-label="Category">{cats.map((c) => <Chip key={c} slot={catSlot(c)} on={c === cat} onClick={() => setCat(c)}>{c}</Chip>)}</div>
      <Field label="Category" hint="Pick above or type your own."><CatInput id="money-cats" value={cat} onChange={setCat} options={cats} /></Field>
    </>}
    <Field label="Date"><input className="input" type="date" min={FIRST} max={LAST} value={day} onChange={(e) => setDay(e.target.value)} /></Field>
    <Field label="Note"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} /></Field>
  </Sheet>;
}

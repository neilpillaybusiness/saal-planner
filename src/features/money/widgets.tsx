import { PlusIcon } from '@phosphor-icons/react';
import { useId, useMemo, useState } from 'react';
import { relative, today, type ISO } from '@/lib/date';
import { href } from '@/lib/route';
import { useMoney } from '@/lib/money';
import { put, say, useAll, useSettings } from '@/store/store';
import { Block, Chip, Num, Sticker } from '@/ui/kit';
import { catSlot } from './CatPick';
import { dueSoon, r2, safeToSpend, working, ym } from './money.logic';
import { togglePaid } from './ops';
import './money.css';

const QUICK = ['Food', 'Eating out', 'Transport', 'Shopping', 'Home', 'Health', 'Fun', 'Other'];

export function MoneyWidget({ date }: { date: ISO }) {
  const tx = useAll('tx'); const bills = useAll('bills'); const pots = useAll('pots');
  const f = useMoney();
  const id = useId();
  const [amount, setAmount] = useState<number>();
  const [picked, setCat] = useState<string>();
  const usual = useSettings().income;
  const safe = useMemo(() => safeToSpend(tx, bills, pots, date, usual), [tx, bills, pots, date, usual]);
  const due = useMemo(() => dueSoon(bills, date, 3), [bills, date]);
  // The categories you actually use come first.
  const chips = useMemo(() => {
    const n = new Map<string, number>();
    for (const t of tx) if (t.dir === 'out' && t.cat !== 'Savings') n.set(t.cat, (n.get(t.cat) ?? 0) + 1);
    return [...new Set([...[...n].sort((a, b) => b[1] - a[1]).map(([c]) => c), ...QUICK])].slice(0, 6);
  }, [tx]);
  const cat = picked ?? chips[0];
  const known = tx.some((t) => ym(t.date) === ym(date) && t.dir === 'in') || safe.income > 0;
  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!amount || amount <= 0) return say('Type an amount first.');
    put('tx', { date, amount: r2(amount), dir: 'out', cat });
    say(`Added ${f(amount)} to ${cat}`);
    setAmount(undefined);
  };
  return <Block title="Money" aside={<a className="link" href={href('money')}>Ledger</a>}>
    {known ? <div className="money-safe">
      <p className="money-figure"><span className="head num money-huge">{f(safe.perDay)}</span> <span>safe to spend {date === today() ? 'today' : 'that day'}</span></p>
      <p className="quiet tiny">{safe.left < 0 ? `${f(-safe.left)} short this month. ` : ''}{working(safe, f, date)}</p>
    </div> : <p className="quiet small money-safe">Add this month's income and you will see what is safe to spend each day. <a className="link" href={href('money')}>Add income</a></p>}
    <form className="money-quick" onSubmit={add}>
      <div className="money-field">
        <label className="sr" htmlFor={id}>Amount spent</label>
        <Num id={id} value={amount} onChange={setAmount} min={0} placeholder="Spent how much?" />
        <button type="submit" className="btn main icon" aria-label="Add expense"><PlusIcon size={18} weight="bold" aria-hidden /></button>
      </div>
      <div className="money-chips scroll-x" role="group" aria-label="Category">{chips.map((c) => <Chip key={c} slot={catSlot(c)} on={c === cat} onClick={() => setCat(c)}>{c}</Chip>)}</div>
    </form>
    {due.length > 0 && <ul className="lines money-due" aria-label="Bills due in the next 3 days">
      {due.map((d) => <li key={d.bill.id + d.m}>
        <Sticker on={false} label={`Mark ${d.bill.name} paid`} onToggle={() => togglePaid(d)} />
        <span className="grow">{d.bill.name}<span className={`tiny ${d.date < date ? 'money-late' : 'quiet'}`}> {d.date < date ? `overdue since ${relative(d.date, date)}` : `due ${relative(d.date, date).replace('Today', 'today').replace('Tomorrow', 'tomorrow')}`}</span></span>
        <span className="num">{f(d.bill.amount)}</span>
      </li>)}
    </ul>}
  </Block>;
}

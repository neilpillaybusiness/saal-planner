import { YEAR } from '@/brand';
import { ChartLineUpIcon, PlusIcon } from '@phosphor-icons/react';
import { useId, useState, type CSSProperties } from 'react';
import { addMonths, MONTHS, month, today, year } from '@/lib/date';
import { useMoney } from '@/lib/money';
import { act, del, put, useAll } from '@/store/store';
import type { Debt } from '@/store/schema';
import { Blank, Block, Field, Num, Sheet } from '@/ui/kit';
import { payoff, sinking, spell, type Plan } from './debt.logic';
import { r2, total } from './money.logic';

export function Debts() {
  const debts = useAll('debts');
  const f = useMoney();
  const [edit, setEdit] = useState<Debt | 'new' | null>(null);
  const [extra, setExtra] = useState(0);
  const add = <button type="button" className="btn main" onClick={() => setEdit('new')}><PlusIcon weight="bold" aria-hidden />Add debt</button>;
  const bills = useAll('bills'); const unbilled = debts.filter((d) => d.min > 0 && d.balance > 0 && !bills.some((b) => b.name.trim().toLowerCase() === d.name.trim().toLowerCase()));
  const mins = total(debts.map((d) => d.min));
  const owed = total(debts.map((d) => d.balance));
  const step = owed > 200000 ? 1000 : owed > 20000 ? 500 : owed > 2000 ? 50 : 5;
  const max = Math.max(step * 20, Math.ceil((mins * 2) / step) * step);
  const smallLine = [owed]; const highLine = [owed];
  const small = payoff(debts, extra, 'smallest', (n) => smallLine.push(n));
  const high = payoff(debts, extra, 'highest', (n) => highLine.push(n));
  const gap = small.months === null || high.months === null ? 0 : r2(small.interest - high.interest) || small.months - high.months;
  const better = gap > 0 ? 'highest' : gap < 0 ? 'smallest' : null;
  const bad = sinking(debts);
  return <>
    {!debts.length ? <Block title="Debts"><Blank action={add}>Add each loan or card with its balance, yearly rate and minimum payment, and see which order clears them sooner.</Blank></Block> : <div className="cols wide">
      <Block title="Two ways to pay it off">
        {bad.map(({ debt, interest }) => <p key={debt.id} className="money-warn" role="alert"><strong>{debt.name} is growing.</strong> Its minimum of {f(debt.min)} does not cover the {f(interest)} of interest added each month. Pay more than {f(interest)} on it, or ask the lender about the rate.</p>)}
        <p className="money-figure"><span className="head num money-huge">{f(r2(mins + extra))}</span> <span>a month in all</span></p>
        <p className="fig quiet small">{f(mins)} minimums + {f(extra)} extra</p>
        <label className="money-slide"><span>Extra each month, on top of the minimums</span>
          <input type="range" min={0} max={max} step={step} value={Math.min(extra, max)} onChange={(e) => setExtra(Number(e.target.value))} aria-valuetext={f(extra)} style={{ '--at': `${(Math.min(extra, max) / max) * 100}%` } as CSSProperties} />
        </label>
        <div className="money-ways">
          <Way title="Smallest first" plan={small} best={better === 'smallest'} />
          <Way title="Highest rate first" plan={high} best={better === 'highest'} />
        </div>
        <p className="money-compare">{verdict(small, high, f)}</p>
        <p className="quiet tiny">Worked month by month: interest is the balance × yearly rate ÷ 12. Minimums are paid on all, the rest goes to the first in line, and a cleared debt's payment moves to the next.</p>
      </Block>
      <div>
        <Block title="What you owe" aside={add}>
          <p className="money-figure"><span className="head num money-huge">{f(owed)}</span> <span>in total</span></p>
          <ul className="lines">{debts.map((d) => <li key={d.id}>
            <button type="button" className="money-row" onClick={() => setEdit(d)}><span className="money-row-what">{d.name}<span className="fig quiet tiny">{d.rate}% a year, minimum {f(d.min)}</span></span><span className="fig num">{f(d.balance)}</span><span className="sr">, edit</span></button>
          </li>)}</ul>
          {unbilled.length > 0 && <div className="stack money-pad"><p className="quiet small">The minimums are not in your bills yet, so “safe to spend” does not know about them.</p><button type="button" className="btn" onClick={() => act(`Added ${unbilled.length} to your bills`, () => unbilled.forEach((d) => put('bills', { name: d.name, amount: d.min, day: 5, every: 'month', from: today(), cat: 'Other' })))}>Add the minimums to my bills</button></div>}
        </Block>
        {owed > 0 && <Block title="Balance over time"><Fall small={smallLine} high={highLine} /></Block>}
      </div>
    </div>}
    {edit && <DebtSheet debt={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
  </>;
}

function verdict(a: Plan, b: Plan, f: (n: number) => string) {
  if (a.months === null || b.months === null) return 'At this payment the debts are not cleared. Raise the extra until both ways show a finish.';
  const d = r2(a.interest - b.interest);
  if (Math.abs(d) < 1 && a.months === b.months) return 'Both ways come out the same here. Pick the one you will stick with.';
  const win = d >= 0 ? 'Highest rate first' : 'Smallest first';
  const sooner = Math.abs(a.months - b.months);
  return `${win} saves ${f(Math.abs(d))} in interest${sooner ? ` and finishes ${spell(sooner)} ${(d >= 0 ? b.months < a.months : a.months < b.months) ? 'sooner' : 'later'}` : ''}.`;
}

function Way({ title, plan, best }: { title: string; plan: Plan; best: boolean }) {
  const f = useMoney();
  const end = (n: number) => { const d = addMonths(today(), n); return year(d) > YEAR ? `after ${YEAR}` : MONTHS[month(d) - 1]; };
  return <div className={best ? 'best' : ''}>
    <h3>{title}</h3>
    {best && <p className="money-tag fig tiny">Costs less</p>}
    {plan.months === null ? <p className="money-err">Never clears at this payment.</p> : <>
      <p className="head num money-big">{spell(plan.months)}</p>
      <p className="quiet small">{end(plan.months).startsWith('after') ? `free ${end(plan.months)}, in ${plan.months} months` : `free by ${end(plan.months)}`}</p>
      <p className="fig num small">{f(plan.interest)} interest</p>
    </>}
    <ol>{plan.cleared.map((c) => <li key={c.id} className="quiet small"><span>{c.name}</span><span className="fig tiny">{end(c.month)}</span></li>)}</ol>
  </div>;
}

/** What is still owed, month by month, for both orders. */
function Fall({ small, high }: { small: number[]; high: number[] }) {
  const f = useMoney();
  const id = useId();
  // Ten years is as far as the drawing goes; a plan that never clears would otherwise flatten the other.
  const n = Math.min(120, Math.max(small.length, high.length) - 1) || 1;
  const top = Math.max(1, ...small.slice(0, n + 1), ...high.slice(0, n + 1));
  const W = 320; const H = 140;
  const line = (v: number[]) => Array.from({ length: n + 1 }, (_, i) => `${i ? 'L' : 'M'}${((i / n) * W).toFixed(1)} ${(H - ((v[i] ?? v[v.length - 1]) / top) * (H - 6)).toFixed(1)}`).join(' ');
  return <figure className="money-fall">
    <p className="fig quiet tiny">{f(top)}</p>
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label={`Balance falling from ${f(small[0])} over ${spell(n)}. Highest rate first leaves ${f(high[Math.min(n, high.length - 1)])} and smallest first ${f(small[Math.min(n, small.length - 1)])} at the end of the chart.`}>
      <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--fill)" stopOpacity="0.16" /><stop offset="1" stopColor="var(--fill)" stopOpacity="0" /></linearGradient></defs>
      <path d={`${line(high)} L${W} ${H} L0 ${H} Z`} fill={`url(#${id})`} />
      <path d={line(high)} className="money-fall-high" /><path d={line(small)} className="money-fall-small" />
    </svg>
    <p className="row spread fig quiet tiny"><span>Now</span><span>{spell(n)}</span></p>
    <figcaption className="tiny"><span><i />Highest rate first</span><span><i className="small-first" />Smallest first</span></figcaption>
  </figure>;
}

function DebtSheet({ debt, onClose }: { debt?: Debt; onClose: () => void }) {
  const [name, setName] = useState(debt?.name ?? '');
  const [balance, setBalance] = useState(debt?.balance);
  const [rate, setRate] = useState(debt?.rate);
  const [min, setMin] = useState(debt?.min);
  const [err, setErr] = useState('');
  const save = () => {
    if (!name.trim()) return setErr('Name the loan or card.');
    if (balance === undefined || balance < 0) return setErr('Type what is still owed.');
    if (rate === undefined || rate < 0) return setErr('Type the yearly interest rate. Use 0 if there is none.');
    if (min === undefined || min < 0) return setErr('Type the minimum you must pay each month.');
    put('debts', { id: debt?.id, name: name.trim(), balance: r2(balance), rate, min: r2(min) });
    onClose();
  };
  return <Sheet title={debt ? 'Edit debt' : 'Add debt'} onClose={onClose} onSubmit={save}
    foot={<>{debt ? <button type="button" className="btn danger" onClick={() => { act(`Deleted ${debt.name}`, () => del('debts', debt.id)); onClose(); }}>Delete</button> : <span />}<button type="submit" className="btn main">{debt ? 'Save changes' : 'Add debt'}</button></>}>
    <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Credit card, car loan" /></Field>
    <Field label="Balance still owed"><Num value={balance} onChange={setBalance} min={0} /></Field>
    <Field label="Interest rate, % a year"><Num value={rate} onChange={setRate} min={0} /></Field>
    <Field label="Minimum payment each month"><Num value={min} onChange={setMin} min={0} /></Field>
    {err && <p className="money-err" role="alert">{err}</p>}
  </Sheet>;
}

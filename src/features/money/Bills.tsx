import { PlusIcon, ReceiptIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { inYear, dom, short, today } from '@/lib/date';
import { useMoney } from '@/lib/money';
import { useAll, useSettings } from '@/store/store';
import type { Bill } from '@/store/schema';
import { Blank, Block, Sticker } from '@/ui/kit';
import { BillSheet } from './BillSheet';
import { catSlot } from './CatPick';
import { dueIn, duesIn, monthDays, monthName, shiftYm, subscriptions, total, ym, yearlyCost, type Due } from './money.logic';
import { togglePaid } from './ops';

const EVERY = { month: 'Every month', quarter: 'Every 3 months', year: 'Every year' } as const;
export function Bills() {
  const bills = useAll('bills');
  const f = useMoney();
  const date = today(); const m = ym(date);
  const [edit, setEdit] = useState<Bill | 'new' | null>(null);
  const dues = duesIn(bills, m);
  const unpaid = dues.filter((d) => !d.paid);
  const later = bills.filter((b) => !dueIn(b, m)).map((b) => {
    for (let i = 1; i < 12; i++) { const d = dueIn(b, shiftYm(m, i)); if (d && inYear(d)) return { b, d }; }
    return { b, d: '' };
  }).sort((a, b) => a.d.localeCompare(b.d));
  const subs = subscriptions(bills);
  const add = <button type="button" className="btn main" onClick={() => setEdit('new')}><PlusIcon weight="bold" aria-hidden />Add bill</button>;

  if (!bills.length) return <Block title="Bills"><Blank action={add}>Rent, subscriptions, loan instalments and SIPs go here. Each one shows on the month line on the day it is due.</Blank>{edit && <BillSheet onClose={() => setEdit(null)} />}</Block>;

  const row = (d: Due) => <li key={d.bill.id}>
    <Sticker on={d.paid} label={`${d.bill.name} paid for ${monthName(m)}`} onToggle={() => togglePaid(d)} />
    <button type="button" className="money-row" onClick={() => setEdit(d.bill)}>
      <i className={`dot s${catSlot(d.bill.cat)}`} aria-hidden />
      <span className="money-row-what"><span className={d.paid ? 'strike' : ''}>{d.bill.name}</span><span className={`small ${!d.paid && d.date < date ? 'money-late' : 'quiet'}`}>{d.paid ? 'Paid' : d.date < date ? 'Overdue' : 'Due'} {short(d.date)}{d.bill.every !== 'month' ? `, ${EVERY[d.bill.every].toLowerCase()}` : ''}</span></span>
      <span className="fig num">{f(d.bill.amount)}</span><span className="sr">, edit</span>
    </button>
  </li>;

  return <>
    <Block title={`${monthName(m)} on a line`} aside={add}>
      <MonthLine m={m} day={dom(date)} dues={dues} />
      <p className="quiet small money-pad">{unpaid.length ? `${f(total(unpaid.map((d) => d.bill.amount)))} still to pay this month, across ${unpaid.length} ${unpaid.length === 1 ? 'bill' : 'bills'}. Filled pills are to pay, outlined ones are paid.` : 'Everything due this month is paid.'}</p>
    </Block>
    <div className="cols two">
      <Block title="This month" aside={unpaid.length ? `${unpaid.length} to pay` : 'all paid'}><ul className="lines">{dues.map(row)}</ul></Block>
      <div>
        {subs.count > 0 && <Block title="Subscriptions">
          <p className="money-figure"><span className="head num money-huge">{f(subs.yearly)}</span> <span>a year</span></p>
          <p className="quiet">{f(subs.monthly)} a month is {f(subs.yearly)} a year, across {subs.count} {subs.count === 1 ? 'subscription' : 'subscriptions'}.</p>
        </Block>}
        <Block title="Other bills" aside={`All bills: ${f(total(bills.map(yearlyCost)))} a year`}>
          {later.length ? <ul className="lines">{later.map(({ b, d }) => <li key={b.id}>
            <button type="button" className="money-row" onClick={() => setEdit(b)}><i className={`dot s${catSlot(b.cat)}`} aria-hidden /><span className="money-row-what">{b.name}<span className="quiet small">{EVERY[b.every]}, {d ? `next ${short(d)}` : 'not due again this year'}</span></span><span className="fig num">{f(b.amount)}</span></button>
          </li>)}</ul> : <p className="quiet">Every bill you have falls due this month.</p>}
        </Block>
      </div>
    </div>
    {edit && <BillSheet bill={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
  </>;
}

function MonthLine({ m, day, dues }: { m: string; day: number; dues: Due[] }) {
  const f = useMoney(); const { currency } = useSettings();
  const days = monthDays(m);
  const said = dues.length ? dues.map((d) => `${d.bill.name} on the ${dom(d.date)}${d.paid ? ', paid' : ''}`).join('; ') : 'nothing due';
  return <div className="money-line" role="img" aria-label={`${monthName(m)}: ${said}`}>
    {Array.from({ length: days }, (_, i) => i + 1).map((n) => <div key={n} className={n === day ? 'now' : n < day ? 'past' : ''}>
      <span className="fig">{n}</span>
      {dues.filter((d) => dom(d.date) === n).map((d) => <i key={d.bill.id} className={`money-due-pill fig ${d.paid ? 'paid' : ''}`} title={`${d.bill.name}, ${f(d.bill.amount)}${d.paid ? ', paid' : ''}`}>{d.bill.amount < 10000 ? Math.round(d.bill.amount).toLocaleString(currency === 'INR' ? 'en-IN' : undefined) : f(d.bill.amount, true)}</i>)}
    </div>)}
  </div>;
}

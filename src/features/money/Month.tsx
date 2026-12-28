import { YEAR } from '@/brand';
import { CaretLeftIcon, CaretRightIcon, PlusIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { phase, dom, today } from '@/lib/date';
import { useMoney } from '@/lib/money';
import { useAll, useSettings } from '@/store/store';
import type { Tx } from '@/store/schema';
import { Block, Blank, Ring } from '@/ui/kit';
import { Breakdown } from './Breakdown';
import { CsvSheet } from './CsvSheet';
import { Ledger } from './Ledger';
import { incomeOf, inMonth, monthDays, monthName, r2, safeToSpend, shiftYm, spentOf, working, ym } from './money.logic';
import { TxSheet } from './TxSheet';

export function Month() {
  const tx = useAll('tx'); const bills = useAll('bills'); const pots = useAll('pots');
  const f = useMoney();
  const date = today();
  const [m, setM] = useState(ym(date));
  const [edit, setEdit] = useState<Tx | 'new' | null>(null);
  const [csv, setCsv] = useState(false);
  const rows = useMemo(() => inMonth(tx, m), [tx, m]);
  const usual = useSettings().income;
  const safe = useMemo(() => safeToSpend(tx, bills, pots, date, usual), [tx, bills, pots, date, usual]);
  const running = m === ym(date);
  const income = incomeOf(rows); const spent = spentOf(rows);
  const left = r2(income - spent);
  // While the month runs, spending is measured against what is expected, not only what has landed.
  const base = running ? safe.income : income;
  const used = base > 0 ? spent / base : 0;
  const gone = running ? (phase() === 'before' ? 0 : dom(date) / monthDays(m)) : m < ym(date) ? 1 : 0;
  const blank = !rows.length && base <= 0;
  const pct = Math.round(used * 100); const gonePct = Math.round(gone * 100);
  return <>
    <div className="money-bar">
      <div className="row money-month-nav">
        <button type="button" className="btn icon" aria-label="Previous month" disabled={m <= `${YEAR}-01`} onClick={() => setM(shiftYm(m, -1))}><CaretLeftIcon weight="bold" /></button>
        <h2 className="head money-month" aria-live="polite">{monthName(m, true)}</h2>
        <button type="button" className="btn icon" aria-label="Next month" disabled={m >= `${YEAR}-12`} onClick={() => setM(shiftYm(m, 1))}><CaretRightIcon weight="bold" /></button>
      </div>
      <div className="row wrap">
        <button type="button" className="btn" onClick={() => setCsv(true)}>Import or export CSV</button>
        <button type="button" className="btn main" onClick={() => setEdit('new')}><PlusIcon weight="bold" aria-hidden />Add entry</button>
      </div>
    </div>

    {blank ? <section className="block lit" aria-label={`${monthName(m)} totals`}>
      <Blank action={<button type="button" className="btn" onClick={() => setEdit('new')}>Add entry</button>}>{running ? "Add this month's income and you will see what is safe to spend each day." : `Nothing was recorded for ${monthName(m)}.`}</Blank>
    </section> : <section className="block lit money-hero" aria-label={`${monthName(m)} totals`}>
      <div className="money-say">
        <p className="fig quiet small">{running ? 'Safe to spend per day' : left < 0 ? 'Overspent' : 'Left over'}</p>
        <p className="head num money-mega">{f(running ? safe.perDay : Math.abs(left))}</p>
        <p className="quiet small">{running ? working(safe, f, date) : `${f(income)} in − ${f(spent)} spent`}</p>
        {running && safe.left < 0 && <p className="money-err small">{f(-safe.left)} short for the rest of the month after bills and pots.</p>}
      </div>
      <div className="money-use">
        <div className="money-rings">
          <Ring value={used} size={184} width={16} label={base > 0 ? `${pct} percent of the month's money is spent` : 'No income recorded to measure spending against'} />
          <Ring value={gone} size={140} width={8} tone="fill-3" label={`${gonePct} percent of ${monthName(m)} has gone`}>
            {base > 0 ? <><b className="head num money-pc">{pct}<small>%</small></b><span className="fig quiet tiny">used</span></> : <span className="fig quiet tiny">no income</span>}
          </Ring>
        </div>
        <ul className="money-key fig tiny">
          <li><i className="dot" />{base > 0 ? `${pct}% of ${f(base)} spent` : 'Nothing to measure against'}</li>
          <li><i className="dot money-key-gone" />{gonePct}% of {monthName(m)} gone</li>
        </ul>
      </div>
      <dl className="money-panels">
        <div><dt>Income</dt><dd className="head num">{f(income)}</dd></div>
        <div><dt>Spent</dt><dd className="head num">{f(spent)}</dd></div>
        <div><dt>{left < 0 ? 'Overspent' : 'Left'}</dt><dd className="head num">{f(Math.abs(left))}</dd></div>
      </dl>
    </section>}

    <Breakdown m={m} date={date} tx={tx} />
    <Block title="Ledger">
      {rows.length ? <Ledger rows={rows} onEdit={setEdit} /> : <Blank action={<button type="button" className="btn" onClick={() => setEdit('new')}>Add entry</button>}>Nothing recorded for {monthName(m)}. Add an entry and it is listed here, day by day.</Blank>}
    </Block>
    {edit && <TxSheet tx={edit === 'new' ? undefined : edit} date={running ? date : `${m}-01`} onClose={() => setEdit(null)} />}
    {csv && <CsvSheet onClose={() => setCsv(false)} />}
  </>;
}

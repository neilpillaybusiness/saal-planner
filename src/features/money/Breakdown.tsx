import { useState } from 'react';
import { dom, type ISO } from '@/lib/date';
import { useMoney } from '@/lib/money';
import { act, del, put, useAll } from '@/store/store';
import type { Tx } from '@/store/schema';
import { Block, Field, Num, Sheet } from '@/ui/kit';
import { CatInput, catSlot, useCats } from './CatPick';
import { byCategory, compare, inMonth, monthDays, monthName, r2, ym } from './money.logic';

export function Breakdown({ m, date, tx }: { m: string; date: ISO; tx: Tx[] }) {
  const budgets = useAll('budgets');
  const f = useMoney();
  const [open, setOpen] = useState(false);
  const rows = byCategory(inMonth(tx, m), budgets);
  const top = Math.max(1, ...rows.map((r) => r.spent));
  const through = m === ym(date) ? dom(date) / monthDays(m) : m < ym(date) ? 1 : 0;
  const anyLimit = rows.some((r) => r.limit);
  return <Block title="Where it went" aside={<button type="button" className="link" onClick={() => setOpen(true)}>Set budgets</button>}>
    {rows.length ? <ul className="money-cats">{rows.map((r) => {
      const over = r.limit ? r2(r.spent - r.limit) : 0;
      return <li key={r.cat}>
        <p><span><i className={`dot s${catSlot(r.cat)}`} aria-hidden />{r.cat}</span><span className="fig num">{f(r.spent)}{r.limit ? <span className="quiet"> of {f(r.limit)}</span> : null}</span></p>
        {/* With a budget the track is the budget; without one the grey bar is measured against the biggest category. */}
        <div className="money-track" aria-hidden="true" data-plain={!r.limit || undefined}>
          <i style={{ width: `${Math.min(100, (r.spent / (r.limit || top)) * 100)}%` }} />
          {r.limit && through > 0 && through < 1 ? <b style={{ left: `${through * 100}%` }} /> : null}
        </div>
        {over > 0 && <p className="money-err tiny">{f(over)} over budget</p>}
      </li>;
    })}</ul> : <p className="quiet">Spending shows here by category, biggest first.</p>}
    {anyLimit && through > 0 && through < 1 && <p className="quiet tiny money-pad-top">The upright mark is today: {Math.round(through * 100)}% of {monthName(m)} has gone. Grey bars have no budget.</p>}
    <p className="money-compare">{compare(tx, m, date, f)}</p>
    {open && <Budgets onClose={() => setOpen(false)} />}
  </Block>;
}

function Budgets({ onClose }: { onClose: () => void }) {
  const budgets = useAll('budgets');
  const cats = useCats('out');
  const f = useMoney();
  const [cat, setCat] = useState('');
  const [limit, setLimit] = useState<number>();
  const save = () => {
    const name = cat.trim();
    if (!name || !limit || limit <= 0) return;
    put('budgets', { id: budgets.find((b) => b.cat === name)?.id, cat: name, limit });
    setCat(''); setLimit(undefined);
  };
  return <Sheet title="Monthly budgets" onClose={onClose} onSubmit={save} foot={<><button type="button" className="btn" onClick={onClose}>Done</button><button type="submit" className="btn main" disabled={!cat.trim() || !limit}>Save budget</button></>}>
    <Field label="Category"><CatInput id="money-budget-cats" value={cat} onChange={setCat} options={cats} /></Field>
    <Field label="Most to spend in a month"><Num value={limit} onChange={setLimit} min={0} /></Field>
    {budgets.length ? <ul className="lines">{budgets.map((b) => <li key={b.id}>
      <button type="button" className="grow link money-left" onClick={() => { setCat(b.cat); setLimit(b.limit); }}>{b.cat}</button>
      <span className="num">{f(b.limit)}</span>
      <button type="button" className="btn bare" aria-label={`Remove budget for ${b.cat}`} onClick={() => act(`Removed ${b.cat} budget`, () => del('budgets', b.id))}>Remove</button>
    </li>)}</ul> : <p className="quiet">No budgets yet. Set one for the category that tends to run away.</p>}
  </Sheet>;
}

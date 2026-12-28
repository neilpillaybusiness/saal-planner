import { useState } from 'react';
import { useMoney } from '@/lib/money';
import { useSettings } from '@/store/store';
import { Block, Field, Num } from '@/ui/kit';
import { breakEven, hourly, priceChange } from './work.logic';

function useInputs<K extends string>(keys: readonly K[]) {
  const [v, setV] = useState<Partial<Record<K, number>>>({});
  const field = (k: K, label: string, min?: number) => <Field key={k} label={label}><Num value={v[k]} onChange={(n) => setV((old) => ({ ...old, [k]: n }))} min={min} /></Field>;
  return { v, field, ready: keys.every((k) => v[k] !== undefined) };
}

export function Calculators() {
  return <div className="cols three work-calcs"><Hourly /><BreakEven /><Price /></div>;
}

function Hourly() {
  const f = useMoney();
  const { v, field, ready } = useInputs(['income', 'costs', 'tax', 'hours', 'weeks'] as const);
  const r = ready ? hourly(v.income!, v.costs!, v.tax!, v.hours!, v.weeks!) : null;
  return <Block className="work-calc" title="Hourly rate">
    <div className="work-grid">{field('income', 'Keep per year', 0)}{field('costs', 'Costs per year', 0)}{field('tax', 'Tax, %', 0)}{field('hours', 'Billable hours a week', 0)}{field('weeks', 'Weeks worked a year', 0)}</div>
    <div role="status" className="work-result">{r ? <><p className="work-figure"><span className="head num work-huge">{f(r.rate)}</span> <span>an hour</span></p><p className="quiet small">({f(v.income!)} to keep + {f(v.costs!)} costs + {f(Math.round(r.tax))} tax) ÷ {r.hours} billable hours</p></>
      : <p className="quiet small">{ready ? 'Hours and weeks must be above zero, and tax under 100%.' : 'Rate = (what you keep + costs + tax) ÷ billable hours. Fill all five.'}</p>}</div>
  </Block>;
}

function BreakEven() {
  const f = useMoney(); const { currency } = useSettings();
  const { v, field, ready } = useInputs(['fixed', 'price', 'cost'] as const);
  const r = ready ? breakEven(v.fixed!, v.price!, v.cost!) : null;
  return <Block className="work-calc" title="Break-even">
    <div className="work-grid">{field('fixed', 'Fixed costs a month', 0)}{field('price', 'Price per unit', 0)}{field('cost', 'Cost per unit', 0)}</div>
    <div role="status" className="work-result">{r ? <><p className="work-figure"><span className="head num work-huge">{r.units.toLocaleString(currency === 'INR' ? 'en-IN' : undefined)}</span> <span>units a month</span></p><p className="quiet small">{f(v.fixed!)} ÷ ({f(v.price!)} − {f(v.cost!)}) = {f(v.fixed!)} ÷ {f(r.margin)}, rounded up</p></>
      : <p className="quiet small">{ready ? 'The price does not cover the cost of a unit, so no number of sales breaks even.' : 'Units = fixed costs ÷ (price − cost per unit). Fill all three.'}</p>}</div>
  </Block>;
}

function Price() {
  const f = useMoney();
  const { v, field, ready } = useInputs(['price', 'cost', 'units', 'up', 'sales'] as const);
  const r = ready ? priceChange(v.price!, v.cost!, v.units!, v.up!, v.sales!) : null;
  return <Block className="work-calc" title="Price change">
    <div className="work-grid">{field('price', 'Price now', 0)}{field('cost', 'Cost per unit', 0)}{field('units', 'Units a month', 0)}{field('up', 'Price change, %')}{field('sales', 'Sales change, %')}</div>
    <div role="status" className="work-result">{r ? <>
      <p className="work-figure"><span className="head num work-huge">{f(Math.abs(Math.round(r.change)))}</span> <span>{r.change < 0 ? 'less' : 'more'} a month</span></p>
      <p className="quiet small">({f(r.newPrice)} − {f(v.cost!)}) × {Math.round(r.newUnits)} = {f(Math.round(r.after))}, against {f(Math.round(r.before))} now</p>
      {r.evenPct !== null && <p className="small">You are level if sales {r.evenPct < 0 ? `fall by ${Math.abs(Math.round(r.evenPct))}%` : `rise by ${Math.round(r.evenPct)}%`}.</p>}
    </> : <p className="quiet small">Profit = (price − cost) × units, before and after. A minus sign means a cut. Fill all five.</p>}</div>
  </Block>;
}

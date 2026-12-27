import { useState } from 'react';
import { long } from '@/lib/date';
import { useMoney } from '@/lib/money';
import type { Tx } from '@/store/schema';
import { catSlot } from './CatPick';
import { byDay } from './money.logic';

export function Ledger({ rows, onEdit }: { rows: Tx[]; onEdit: (t: Tx) => void }) {
  const f = useMoney();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const cats = [...new Set(rows.map((t) => t.cat))].sort();
  const pick = cats.includes(cat) ? cat : '';
  const want = q.trim().toLowerCase();
  const shown = rows.filter((t) => (!pick || t.cat === pick) && (!want || `${t.note ?? ''} ${t.cat} ${t.amount}`.toLowerCase().includes(want)));
  const days = byDay(shown);
  return <>
    <div className="money-filters">
      <label><span className="sr">Search entries</span><input className="input" type="search" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} /></label>
      <label><span className="sr">Filter by category</span><select className="input" value={pick} onChange={(e) => setCat(e.target.value)}><option value="">All categories</option>{cats.map((c) => <option key={c}>{c}</option>)}</select></label>
    </div>
    {(want || pick) && <p className="quiet small" role="status">{shown.length} of {rows.length} entries</p>}
    {!days.length && <p className="quiet money-pad">Nothing matches. Clear the search or choose All categories.</p>}
    <div className="money-days">{days.map((d) => <div key={d.date} className="money-day">
      <h3><span>{long(d.date)}</span><span className="num">{[d.out ? `${f(d.out)} out` : '', d.in ? `${f(d.in)} in` : ''].filter(Boolean).join(', ')}</span></h3>
      <ul>{d.rows.map((t) => <li key={t.id}>
        <button type="button" className="money-row" onClick={() => onEdit(t)}>
          <i className={`dot s${catSlot(t.cat)}`} aria-hidden />
          <span className="money-row-what">{t.note || t.cat}{t.note && <span className="quiet tiny">{t.cat}</span>}</span>
          <span className={`fig num ${t.dir === 'in' ? 'money-in' : ''}`}>{t.dir === 'in' ? '+ ' : ''}{f(t.amount)}</span>
          <span className="sr">, edit</span>
        </button>
      </li>)}</ul>
    </div>)}</div>
  </>;
}

import { CalendarPlusIcon, ChartLineUpIcon, FunnelIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { clampDay, dom, mon3, month, toISO, today, type ISO } from '@/lib/date';
import { useMoney } from '@/lib/money';
import { put, say, useAll, useSettings } from '@/store/store';
import type { BizWeek } from '@/store/schema';
import { Block, Field, Num } from '@/ui/kit';
import { Calculators } from './Calculators';
import { Columns, Lines } from './Charts';
import { rowFor, summary, weeks } from './work.logic';

const label = (d: ISO) => { const x = clampDay(d); return `${dom(x)} ${mon3(month(x))}`; };

export function NumbersTab() {
  const all = useAll('bizweeks'); const deals = useAll('deals');
  const f = useMoney();
  const { weekStart } = useSettings();
  const list = weeks(today(), weekStart);
  const rows = list.map((w) => rowFor(all, w, weekStart));
  const won = deals.filter((d) => d.stage === 'won' && clampDay(toISO(new Date(d.u))) >= clampDay(list[0])).length;
  const s = summary(rows, won);
  const any = rows.some(Boolean);
  const [week, setWeek] = useState(list[list.length - 1]);
  return <>
    <div className="cols wide">
      <Block title={list.length < 12 ? 'This year so far' : 'Last 12 weeks'}>
        {any ? <>
          <p className="work-figure"><span className="head num work-huge">{f(Math.abs(s.profit))}</span> <span>{s.profit < 0 ? 'loss' : 'profit'}</span></p>
          <p className="quiet small">{f(s.revenue)} revenue − {f(s.costs)} costs</p>
          <Lines weeks={list.map(label)} a={rows.map((r) => r?.revenue ?? 0)} b={rows.map((r) => r?.costs ?? 0)} names={['Revenue', 'Costs']} />
          <h3 className="work-sub">Leads and calls</h3>
          <Columns weeks={list.map(label)} a={rows.map((r) => r?.leads ?? 0)} b={rows.map((r) => r?.calls ?? 0)} names={['Leads', 'Calls']} />
          <details className="work-details"><summary>Show the numbers</summary>
            <div className="scroll-x"><table className="work-table"><thead><tr><th scope="col">Week of</th><th scope="col">Revenue</th><th scope="col">Costs</th><th scope="col">Leads</th><th scope="col">Calls</th></tr></thead>
              <tbody>{list.map((w, i) => <tr key={w}><th scope="row">{label(w)}</th><td className="num">{f(rows[i]?.revenue ?? 0)}</td><td className="num">{f(rows[i]?.costs ?? 0)}</td><td className="num">{rows[i]?.leads ?? 0}</td><td className="num">{rows[i]?.calls ?? 0}</td></tr>)}</tbody></table></div>
          </details>
        </> : <p className="quiet">Type in one week of numbers and the charts start. Four numbers, a minute once a week.</p>}
      </Block>
      <div>
        <Block title="Add a week">
          <Field label="Week starting"><select className="input" value={week} onChange={(e) => setWeek(e.target.value)}>{[...list].reverse().map((w, i) => <option key={w} value={w}>{label(w)}{i === 0 ? ' (this week)' : ''}</option>)}</select></Field>
          <WeekForm key={week} week={week} />
        </Block>
        <Block title="From lead to sale">
          <dl className="work-funnel">{([['Leads', s.leads, ''], ['Calls', s.calls, s.leadToCall === null ? '' : `${s.leadToCall}% of leads`], ['Won', s.won, s.callToWon === null ? '' : `${s.callToWon}% of calls`]] as const).map(([name, n, of]) => <div key={name}>
            <dt>{name} <span className="fig quiet tiny">{of}</span></dt><dd className="head num">{n}</dd>
            <dd className="bar" aria-hidden><i style={{ width: `${Math.min(100, (n / Math.max(1, s.leads, s.calls, s.won)) * 100)}%` }} /></dd>
          </div>)}</dl>
          <p className="quiet tiny">Won counts clients marked won in Clients and last edited in the weeks shown.</p>
        </Block>
      </div>
    </div>
    <Calculators />
  </>;
}

function WeekForm({ week }: { week: ISO }) {
  // Matched on the week itself, so records saved under another id are edited, not duplicated.
  const { weekStart } = useSettings(); const saved = rowFor(useAll('bizweeks'), week, weekStart);
  const [d, setD] = useState<Partial<BizWeek>>(saved ?? {});
  const fields = [['revenue', 'Revenue'], ['costs', 'Costs'], ['leads', 'Leads'], ['calls', 'Calls']] as const;
  return <form className="work-add" onSubmit={(e) => { e.preventDefault(); put('bizweeks', { id: saved?.id ?? week, week, revenue: d.revenue, costs: d.costs, leads: d.leads, calls: d.calls, note: saved?.note }); say(`Saved week of ${label(week)}`); }}>
    <div className="work-grid">{fields.map(([k, l]) => <Field key={k} label={l}><Num value={d[k]} onChange={(v) => setD({ ...d, [k]: v })} min={0} /></Field>)}</div>
    <button type="submit" className="btn main" disabled={fields.every(([k]) => d[k] === undefined)}>Save week</button>
  </form>;
}

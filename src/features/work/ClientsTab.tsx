import { FunnelIcon, PlusIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { short, toISO, today } from '@/lib/date';
import { useMoney } from '@/lib/money';
import { act, patch, useAll } from '@/store/store';
import type { Deal } from '@/store/schema';
import { Blank, Block, Seg } from '@/ui/kit';
import { DealSheet } from './DealSheet';
import { MessageSheet } from './MessageSheet';
import { chase, DEAL_STAGES, daysQuiet, weighted, type DealStage } from './work.logic';

export function ClientsTab() {
  const deals = useAll('deals');
  const f = useMoney();
  const date = today();
  const [view, setView] = useState<'list' | 'board'>('list');
  const [edit, setEdit] = useState<Deal | 'new' | null>(null);
  const [msg, setMsg] = useState<Deal | null>(null);
  const { now, undated, later } = chase(deals, date);
  const w = weighted(deals);
  const closed = deals.filter((d) => d.stage === 'won' || d.stage === 'lost').sort((a, b) => b.u - a.u);
  const add = <button type="button" className="btn main" onClick={() => setEdit('new')}><PlusIcon weight="bold" aria-hidden />Add client</button>;
  const sheets = <>
    {edit && <DealSheet deal={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} />}
    {msg && <MessageSheet deal={msg} quiet={daysQuiet(msg, date, toISO(new Date(msg.u)))} onClose={() => setMsg(null)} />}
  </>;
  if (!deals.length) return <Block title="Clients"><Blank action={add}>People who might pay you go here, with the next step and its date. The ones due for a message rise to the top.</Blank>{sheets}</Block>;

  const row = (d: Deal) => <li key={d.id}>
    <button type="button" className="work-item grow" onClick={() => setEdit(d)}>
      <span className="work-who"><strong>{d.name}</strong><span className="fig tiny work-kind">{DEAL_STAGES.find((s) => s.id === d.stage)!.name}</span></span>
      <span className="small">{d.next || 'No next step written'}</span>
      {d.nextDate && <span className={`fig tiny ${d.nextDate < date ? 'work-err' : 'quiet'}`}>{d.nextDate < date ? `Overdue since ${short(d.nextDate)}` : d.nextDate === date ? 'Due today' : short(d.nextDate)}</span>}
    </button>
    <span className="work-end">{d.value ? <span className="fig">{f(d.value)}</span> : null}
      {d.stage !== 'won' && d.stage !== 'lost' && <button type="button" className="btn work-msg" onClick={() => setMsg(d)}>Message<span className="sr"> for {d.name}</span></button>}</span>
  </li>;

  return <>
    <div className="work-bar"><Seg label="View" value={view} onChange={setView} options={[{ v: 'list', label: 'List' }, { v: 'board', label: 'Board' }]} />{add}</div>
    {view === 'board' ? <Pipeline deals={deals} onOpen={setEdit} /> : <div className="cols wide">
      <div>
        <Block title="Who to chase today" aside={now.length ? `${now.length}` : undefined}>
          {now.length ? <ul className="lines">{now.map(row)}</ul> : <p className="quiet">Nobody is due today.</p>}
        </Block>
        {undated.length > 0 && <Block title="No date set" aside="Pick a day so they do not slip"><ul className="lines">{undated.map(row)}</ul></Block>}
        {later.length > 0 && <Block title="Coming up"><ul className="lines">{later.map(row)}</ul></Block>}
      </div>
      <div>
        <Block title="Likely value">
          <p className="work-figure"><span className="head num work-huge">{f(w.total)}</span> <span>likely from open deals</span></p>
          <table className="work-table"><caption className="sr">Weighted value by stage</caption><tbody>{w.rows.map((r) => <tr key={r.stage}><th scope="row">{DEAL_STAGES.find((s) => s.id === r.stage)!.name}</th><td className="num">{f(r.value)} × {r.weight * 100}%</td><td className="num">{f(r.counts)}</td></tr>)}</tbody></table>
          <p className="quiet tiny">A rough guide: each open deal counts for the share of its stage.</p>
        </Block>
        {closed.length > 0 && <Block title="Won and lost"><ul className="lines">{closed.map(row)}</ul></Block>}
      </div>
    </div>}
    {sheets}
  </>;
}

function Pipeline({ deals, onOpen }: { deals: Deal[]; onOpen: (d: Deal) => void }) {
  const f = useMoney();
  const move = (d: Deal, stage: DealStage) => act(`Moved ${d.name}`, () => patch('deals', d.id, { stage }));
  return <Block title="Pipeline">
    <div className="work-pipe">{DEAL_STAGES.map((s) => {
      const list = deals.filter((d) => d.stage === s.id);
      return <section key={s.id} className="work-col on" aria-label={s.name} onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); const d = deals.find((x) => x.id === e.dataTransfer.getData('text/plain')); if (d && d.stage !== s.id) move(d, s.id); }}>
        <h3>{s.name} <span className="fig quiet">{list.length}</span></h3>
        {!list.length && <p className="quiet small work-empty">None.</p>}
        <ul>{list.map((d) => <li key={d.id} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', d.id)}>
          <button type="button" className="work-item" onClick={() => onOpen(d)}><span className="work-title">{d.name}</span>{d.value ? <span className="fig quiet tiny">{f(d.value)}</span> : null}</button>
          <label><span className="sr">Stage for {d.name}</span><select className="input work-stage" value={d.stage} onChange={(e) => move(d, e.target.value as DealStage)}>{DEAL_STAGES.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
        </li>)}</ul>
      </section>;
    })}</div>
  </Block>;
}

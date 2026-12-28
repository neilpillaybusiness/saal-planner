import { isOn } from '@/lib/sections';
import { YEAR } from '@/brand';
import { CaretLeftIcon, CaretRightIcon } from '@phosphor-icons/react';
import { useState, type ReactNode } from 'react';
import { daysInMonth, make, mon3, MONTHS, today, year } from '@/lib/date';
import { useLogs, useSettings } from '@/store/store';
import { Blank, Block, Seg } from '@/ui/kit';
import { ML_PER_FLOZ } from '../body/units';
import { sleepHours } from './patterns.logic';

type Kind = 'mood' | 'sleep' | 'water' | 'steps';

const COLUMNS: { v: Kind; label: string }[] = [{ v: 'mood', label: 'Mood' }, { v: 'sleep', label: 'Sleep' }, { v: 'water', label: 'Water' }, { v: 'steps', label: 'Steps' }];

/** The year as tiles beside its monthly averages. Children sit under the table. */
export function YearGrid({ children }: { children?: ReactNode }) {
  const mood = useLogs('mood'); const sleep = useLogs('sleep'); const water = useLogs('water'); const steps = useLogs('steps');
  const s0 = useSettings(); const { targets } = s0; const [kind, setKind] = useState<Kind>('mood'); const y = YEAR;
  const kinds = COLUMNS.filter((c) => c.v === 'mood' || isOn(s0, 'body'));
  const imperial = s0.units === 'imperial'; const inUnits = (ml: number) => (imperial ? ml / ML_PER_FLOZ : ml); const volume = imperial ? 'fl oz' : 'ml';
  const sources: Record<Kind, { top: number; floor: number; digits: number; unit: string; values: Map<string, number> }> = {
    mood: { floor: 1, top: 5, digits: 1, unit: 'out of 5', values: new Map([...mood].flatMap(([d, v]) => (v.mood ? [[d, v.mood]] : []))) },
    sleep: { floor: 4, top: targets.sleep, digits: 1, unit: 'hours', values: new Map([...sleep].map(([d, v]) => [d, sleepHours(v)])) },
    water: { floor: 0, top: Math.round(inUnits(targets.water)), digits: 0, unit: volume, values: new Map([...water].map(([d, v]) => [d, inUnits(v.ml)])) },
    steps: { floor: 0, top: targets.steps, digits: 0, unit: 'steps', values: new Map([...steps].map(([d, v]) => [d, v.n])) },
  };
  const s = sources[kind];
  /** 1 to 5: how far between the floor and the target. */
  const level = (v: number) => Math.max(1, Math.min(5, Math.round(((v - s.floor) / (s.top - s.floor || 1)) * 4) + 1));
  const months = MONTHS.map((_, i) => Array.from({ length: daysInMonth(y, i + 1) }, (__, d) => s.values.get(make(y, i + 1, d + 1))));
  const avg = (src: Map<string, number>, m: number) => { const p = `${y}-${String(m + 1).padStart(2, '0')}`; const v = [...src].filter(([d]) => d.startsWith(p)).map(([, n]) => n); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const table = MONTHS.map((name, m) => ({ name, row: kinds.map(({ v: k }) => { const v = avg(sources[k].values, m); return v === null ? null : sources[k].digits ? v.toFixed(1) : Math.round(v).toLocaleString(); }) })).filter(({ row }) => row.some((v) => v !== null));
  const count = months.flat().filter((v) => v !== undefined).length;
  return <div className="cols wide">
    <Block title={`${y} at a glance`}>
      <Seg label="Colour the year by" value={kind} onChange={setKind} options={kinds} />
      {!count && <Blank>No {kind} logged in {y}. Days fill in as you log them.</Blank>}
      <div className="pat-year" role="img" aria-label={`${kind} by day in ${y}: ${count} days logged. Monthly averages are in the table below.`}>
        {months.map((days, m) => <div key={m} className="pat-month"><span className="fig tiny quiet">{mon3(m + 1)}</span>
          {Array.from({ length: 31 }, (_, d) => { const v = days[d]; return d >= days.length ? <i key={d} className="pat-none" /> : <i key={d} data-l={v === undefined ? undefined : level(v)} title={v === undefined ? `${d + 1} ${mon3(m + 1)}: not logged` : `${d + 1} ${mon3(m + 1)}: ${+v.toFixed(s.digits)} ${s.unit}`} />; })}
        </div>)}
      </div>
      <p className="pat-key tiny quiet"><span>{kind === 'mood' ? 'Rough' : 'Lower'}</span>{[1, 2, 3, 4, 5].map((l) => <i key={l} data-l={l} />)}<span>{kind === 'mood' ? 'Great' : `${s.top} ${s.unit} or more`}</span><span>A stronger square is a higher number.</span></p>
    </Block>
    <div>
    <Block title="Monthly averages">
      {!table.length ? <Blank>No monthly averages yet. Log a mood{isOn(s0, 'body') ? ', a night, water or steps' : ''} and they show here.</Blank> : <div className="scroll-x" tabIndex={0} role="group" aria-label="Monthly averages table">
        <table className="pat-table num">
          <thead><tr><th scope="col">Month</th>{kinds.map((k) => <th scope="col" key={k.v}>{k.v === 'sleep' ? 'Sleep, h' : k.v === 'water' ? `Water, ${volume}` : k.label}</th>)}</tr></thead>
          <tbody>{table.map(({ name, row }) => <tr key={name}><th scope="row">{name}</th>{row.map((v, i) => <td key={i}>{v ?? <span className="quiet">none</span>}</td>)}</tr>)}</tbody>
        </table>
      </div>}
    </Block>
    {children}
    </div>
  </div>;
}

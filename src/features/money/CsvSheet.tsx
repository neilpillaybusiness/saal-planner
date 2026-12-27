import { useMemo, useState } from 'react';
import { today, short, year } from '@/lib/date';
import { useMoney } from '@/lib/money';
import { act, put, useAll } from '@/store/store';
import { Field, Sheet } from '@/ui/kit';
import { dedupe, guessMapping, parseCSV, toCSV, toRows, type Mapping } from './csv.logic';

const COLUMNS: { k: 'date' | 'amount' | 'credit' | 'note' | 'cat' | 'type'; label: string }[] = [
  { k: 'date', label: 'Date' }, { k: 'amount', label: 'Amount, or money out' }, { k: 'credit', label: 'Money in, if separate' },
  { k: 'note', label: 'Description' }, { k: 'cat', label: 'Category' }, { k: 'type', label: 'In or out column' },
];

export function CsvSheet({ onClose }: { onClose: () => void }) {
  const tx = useAll('tx');
  const f = useMoney();
  const [text, setText] = useState('');
  const [map, setMap] = useState<Mapping | null>(null);
  const table = useMemo(() => parseCSV(text), [text]);
  const header = table[0] ?? [];
  const load = (s: string) => { setText(s); const t = parseCSV(s); setMap(t.length > 1 ? guessMapping(t[0]) : null); };
  const result = useMemo(() => {
    if (!map || map.date < 0 || map.amount < 0 || table.length < 2) return null;
    const { rows, skipped } = toRows(table.slice(1), map);
    return { ...dedupe(rows, tx), skipped };
  }, [map, table, tx]);
  const run = () => {
    if (!result?.fresh.length) return;
    act(`Imported ${result.fresh.length} entries`, () => result.fresh.forEach((r) => put('tx', r)));
    onClose();
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob(['﻿' + toCSV(tx)], { type: 'text/csv' }));
    const a = document.createElement('a'); a.href = url; a.download = `ledger-${today()}.csv`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  return <Sheet title="Import or export CSV" onClose={onClose} onSubmit={run}
    foot={<><button type="button" className="btn" onClick={download} disabled={!tx.length}>Export all as CSV</button><button type="submit" className="btn main" disabled={!result?.fresh.length}>{result?.fresh.length ? `Import ${result.fresh.length}` : 'Import'}</button></>}>
    <Field label="Choose a file" hint="A bank statement or spreadsheet saved as CSV. It stays on this device."><input className="input" type="file" accept=".csv,text/csv,text/plain" onChange={(e) => { void e.target.files?.[0]?.text().then(load); }} /></Field>
    <Field label="Or paste it here"><textarea className="input money-paste" value={text} onChange={(e) => load(e.target.value)} placeholder={'date,amount,description\n2027-01-04,-450,Groceries'} /></Field>
    {text.trim() && !map && <p className="money-err" role="alert">Needs a header row and at least one line under it.</p>}
    {map && <>
      <div className="money-map">{COLUMNS.map((c) => <Field key={c.k} label={c.label}>
        <select className="input" value={map[c.k]} onChange={(e) => setMap({ ...map, [c.k]: Number(e.target.value) })}>
          <option value={-1}>Not in this file</option>{header.map((h, i) => <option key={i} value={i}>{h || `Column ${i + 1}`}</option>)}
        </select>
      </Field>)}</div>
      <Field label="Dates are written"><select className="input" value={map.dayFirst ? 'd' : 'm'} onChange={(e) => setMap({ ...map, dayFirst: e.target.value === 'd' })}><option value="d">Day first (31/12/2026)</option><option value="m">Month first (12/31/2026)</option></select></Field>
      {map.credit < 0 && map.type < 0 && <Field label="A positive amount means"><select className="input" value={map.positiveIsIncome ? 'in' : 'out'} onChange={(e) => setMap({ ...map, positiveIsIncome: e.target.value === 'in' })}><option value="out">Money spent</option><option value="in">Money received (spending has a minus sign)</option></select></Field>}
    </>}
    {map && !result && <p className="money-err" role="alert">Pick which columns hold the date and the amount.</p>}
    {result && <div>
      <p role="status"><strong>{result.fresh.length} new</strong>, {result.dupes} already in the ledger, {result.skipped} unreadable.</p>
      {result.fresh.length > 0 && <table className="money-table"><caption className="sr">First entries to be imported</caption>
        <thead><tr><th scope="col">Date</th><th scope="col">What</th><th scope="col">Amount</th></tr></thead>
        <tbody>{result.fresh.slice(0, 5).map((r, i) => <tr key={i}><td>{short(r.date)} {year(r.date)}</td><td>{r.note || r.cat}</td><td className="num">{r.dir === 'in' ? '+ ' : ''}{f(r.amount)}</td></tr>)}</tbody></table>}
    </div>}
  </Sheet>;
}

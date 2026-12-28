/** CSV in and out for the ledger. Pure. */
import { isISO, make, daysInMonth, type ISO } from '@/lib/date';
import type { Tx } from '@/store/schema';

export function parseCSV(text: string): string[][] {
  const src = text.replace(/^\uFEFF/, '');
  const first = src.split(/\r?\n/, 1)[0] ?? '';
  const delim = [',', ';', '\t'].map((d) => [d, first.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: string[][] = [];
  let row: string[] = []; let cell = ''; let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (quoted) {
      if (c === '"' && src[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delim) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim() !== ''));
}

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const build = (y: number, m: number, d: number): ISO | null => {
  const yy = y < 100 ? 2000 + y : y;
  return m >= 1 && m <= 12 && d >= 1 && d <= daysInMonth(yy, m) ? make(yy, m, d) : null;
};
export function parseDate(raw: string, dayFirst: boolean): ISO | null {
  const s = raw.trim();
  if (isISO(s)) return s;
  let x = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s);
  if (x) return build(+x[1], +x[2], +x[3]);
  x = /^(\d{1,2})[-/. ]([A-Za-z]{3,})[-/. ,]+(\d{2,4})/.exec(s);
  if (x) { const m = MON.indexOf(x[2].slice(0, 3).toLowerCase()); return m < 0 ? null : build(+x[3], m + 1, +x[1]); }
  x = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/.exec(s);
  if (x) return dayFirst ? build(+x[3], +x[2], +x[1]) : build(+x[3], +x[1], +x[2]);
  return null;
}
/** Reads "₹1,200.50", "(300)", "450 Dr". Returns a signed number; money going out is negative when the file says so. */
export function parseAmount(raw: string): number | null {
  const s = raw.trim();
  if (!s) return null;
  const neg = /^\(.*\)$/.test(s) || /(^|[^a-z])dr\.?$/i.test(s) || /^[^\d]*-|-$/.test(s);
  let digits = s.replace(/rs\.?|inr|cr\.?$|dr\.?$/gi, '').replace(/[^\d.,]/g, '');
  // The last separator is the decimal point when one or two digits follow it (1.200,50 and 1,200.50); otherwise it groups thousands.
  const comma = /,\d{1,2}$/.test(digits) && !/\.\d*$/.test(digits.replace(/.*,/, ''));
  digits = comma ? digits.replace(/[.,](?=.*,)/g, '').replace(',', '.') : (digits.match(/\./g)?.length ?? 0) > 1 ? digits.replace(/[.,]/g, '') : /^[1-9]\d{0,2}\.\d{3}$/.test(digits) ? digits.replace('.', '') : digits.replace(/,/g, '');
  const n = Number(digits);
  return digits && Number.isFinite(n) ? (neg ? -n : n) : null;
}

export interface Mapping { date: number; amount: number; /** separate money-in column, when the file has two */ credit: number; note: number; cat: number; type: number; dayFirst: boolean; positiveIsIncome: boolean }
/** Best guess from the header row. -1 means "not in this file". */
export function guessMapping(header: string[]): Mapping {
  const find = (...re: RegExp[]) => { for (const r of re) { const i = header.findIndex((h) => r.test(h.trim())); if (i >= 0) return i; } return -1; };
  const credit = find(/credit|deposit|money in/i);
  const debit = find(/debit|withdraw|money out|spent/i);
  return {
    date: find(/date/i), amount: debit >= 0 ? debit : find(/amount|value|amt/i), credit: debit >= 0 ? credit : -1,
    note: find(/note|desc|narration|particular|detail|payee|merchant/i), cat: find(/categ/i), type: find(/^(type|dr ?\/ ?cr|direction)$/i),
    dayFirst: true, positiveIsIncome: false,
  };
}
export type Row = Pick<Tx, 'date' | 'amount' | 'dir' | 'cat' | 'note'>;
const RISKY = /^[=+\-@\t\r]/;
const unguard = (s: string) => (s.startsWith("'") && RISKY.test(s.slice(1)) ? s.slice(1) : s);

/** Turns mapped rows into ledger lines. Rows that cannot be read are counted, never guessed. */
export function toRows(body: string[][], m: Mapping): { rows: Row[]; skipped: number } {
  const rows: Row[] = []; let skipped = 0;
  for (const r of body) {
    const date = parseDate(r[m.date] ?? '', m.dayFirst);
    const main = parseAmount(r[m.amount] ?? '');
    const credit = m.credit >= 0 ? parseAmount(r[m.credit] ?? '') : null;
    let amount = 0; let dir: Tx['dir'] = 'out';
    if (credit) { amount = Math.abs(credit); dir = 'in'; }
    else if (main) {
      amount = Math.abs(main);
      const type = m.type >= 0 ? (r[m.type] ?? '').trim().toLowerCase() : '';
      if (type) dir = /^(in|cr|credit|income|deposit)/.test(type) ? 'in' : 'out';
      else if (m.credit < 0) dir = (main > 0) === m.positiveIsIncome ? 'in' : 'out';
    }
    if (!date || !amount) { skipped++; continue; }
    const note = unguard((r[m.note] ?? '').trim());
    rows.push({ date, amount, dir, cat: unguard((r[m.cat] ?? '').trim()) || 'Other', ...(note ? { note } : {}) });
  }
  return { rows, skipped };
}
const key = (t: Row) => `${t.date}|${t.amount.toFixed(2)}|${t.dir}|${(t.note ?? '').trim().toLowerCase()}`;
/** Drops lines already in the ledger. Counted, so two real identical coffees stay two. */
export function dedupe(incoming: Row[], existing: Row[]): { fresh: Row[]; dupes: number } {
  const have = new Map<string, number>();
  for (const t of existing) have.set(key(t), (have.get(key(t)) ?? 0) + 1);
  const fresh = incoming.filter((t) => { const n = have.get(key(t)) ?? 0; if (n > 0) { have.set(key(t), n - 1); return false; } return true; });
  return { fresh, dupes: incoming.length - fresh.length };
}
/** A leading apostrophe stops spreadsheets running a cell as a formula. */
export function cell(s: string): string {
  const safe = RISKY.test(s) ? `'${s}` : s;
  return /[",\n\r;\t]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
export const toCSV = (tx: Row[]) => ['date,type,amount,category,note', ...[...tx].sort((a, b) => a.date.localeCompare(b.date))
  .map((t) => [t.date, t.dir, String(t.amount), cell(t.cat), cell(t.note ?? '')].join(','))].join('\r\n') + '\r\n';

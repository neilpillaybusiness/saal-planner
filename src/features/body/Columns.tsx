import { dom, short, today, type ISO } from '@/lib/date';

/** Rounded columns, one per day, with an optional dashed target line. */
export function Columns({ days, value, target, label, selected, names }: { days: ISO[]; value: (d: ISO) => number; target?: number; label: string; selected: ISO; /** one short label per day; otherwise every other date */ names?: string[] }) {
  const max = Math.max(target ?? 0, ...days.map(value), 1) * 1.08;
  return (
    <div className={`body-columns ${names ? '' : 'many'}`} role="img" aria-label={label}>
      <div className="plot">
        {days.map((d) => <span key={d} title={short(d)}>{value(d) > 0 && <i className={`${d === selected ? 'now' : ''} ${d === selected && d === today() ? 'live' : ''}`} style={{ height: `${(value(d) / max) * 100}%` }} />}</span>)}
        {target ? <b style={{ bottom: `${(target / max) * 100}%` }} /> : null}
      </div>
      <div className="names" aria-hidden>{days.map((d, i) => <span key={d} className={d === selected ? 'now' : ''}>{names ? names[i] : (days.length - 1 - i) % 2 ? '' : dom(d)}</span>)}</div>
    </div>
  );
}

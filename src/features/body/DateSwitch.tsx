import { add, clampDay, FIRST, isISO, long, today, type ISO } from '@/lib/date';
import { Seg } from '@/ui/kit';

/** Yesterday, today, or any earlier day: people forget and fill in later. */
export function DateSwitch({ date, onChange }: { date: ISO; onChange: (d: ISO) => void }) {
  const t = today(); const y = add(t, -1);
  if (t === FIRST) return <div className="body-date"><p className="quiet small">Filling in {long(t)}</p></div>;
  return (
    <div className="body-date">
      <Seg label="Which day" value={date === t ? 'today' : date === y ? 'yesterday' : 'other'} onChange={(v) => onChange(clampDay(v === 'today' ? t : v === 'yesterday' ? y : add(y, -1)))}
        options={[{ v: 'yesterday', label: 'Yesterday' }, { v: 'today', label: 'Today' }, { v: 'other', label: 'Earlier' }]} />
      <label className="body-inline"><span className="sr">Pick a date</span><input className="input" type="date" min={FIRST} value={date} max={t} onChange={(e) => { if (isISO(e.target.value) && e.target.value <= t) onChange(e.target.value); }} /></label>
      <p className="quiet small" aria-live="polite">Filling in {long(date)}</p>
    </div>
  );
}

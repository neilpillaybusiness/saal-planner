import { useState } from 'react';
import { MONTHS } from '@/lib/date';
import './monthfocus.css';
import { getSettings, setSettings, useSettings } from '@/store/store';

/** One line that says what a month is for. Shown on the month, the year board and Today. */
export function MonthFocus({ m, label }: { m: number; label?: boolean }) {
  const key = String(m).padStart(2, '0'); const saved = useSettings().months?.[key] ?? ''; const [v, setV] = useState(saved);
  const save = () => { const t = v.trim(); if (t !== saved) setSettings({ months: { ...getSettings().months, [key]: t } }); };
  return <label className="cal-focus">{label && <span className="quiet small">{MONTHS[m - 1]} is for</span>}<input value={v} maxLength={90} aria-label={`What ${MONTHS[m - 1]} is for`} placeholder={label ? 'One line, such as finishing the course' : `What is ${MONTHS[m - 1]} for?`} onChange={(e) => setV(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>;
}

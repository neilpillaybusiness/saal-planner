import { useState } from 'react';
import { today } from '@/lib/date';
import { href, useRoute } from '@/lib/route';
import { setSettings, useSettings } from '@/store/store';
import { PageHead } from '@/ui/kit';
import { CycleTab } from './CycleTab';
import { DateSwitch } from './DateSwitch';
import { MoveTab } from './MoveTab';
import { SleepTab } from './SleepTab';
import { WaterFoodTab } from './WaterFoodTab';
import './body.css';

export default function Body() {
  const s = useSettings(); const route = useRoute(); const [date, setDate] = useState(today);
  const on = !!s.cycle?.on;
  const tabs = [{ id: 'water-food', name: 'Food and water' }, { id: 'sleep', name: 'Sleep' }, { id: 'move', name: 'Move' }, ...(on ? [{ id: 'cycle', name: 'Cycle' }] : [])];
  const tab = tabs.find((t) => t.id === route[1])?.id ?? 'water-food';
  return (
    <div className="page">
      <PageHead title="Body" />
      <div className="body-head">
        <nav className="seg" aria-label="Body sections">{tabs.map((t) => <a key={t.id} href={href('body', t.id)} aria-current={t.id === tab ? 'page' : undefined}>{t.name}</a>)}</nav>
        <DateSwitch date={date} onChange={setDate} />
      </div>
      {tab === 'water-food' && <WaterFoodTab date={date} />}
      {tab === 'sleep' && <SleepTab date={date} />}
      {tab === 'move' && <MoveTab date={date} />}
      {tab === 'cycle' && <CycleTab date={date} />}
      {!on && tab === 'water-food' && <p className="body-off quiet small">Period tracking is off. It stays on this device only. <button type="button" className="link" onClick={() => setSettings({ cycle: { on: true, length: s.cycle?.length ?? 28, period: s.cycle?.period ?? 5 } })}>Turn it on</button></p>}
    </div>
  );
}

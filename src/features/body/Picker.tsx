import { useState } from 'react';
import { nowMin, type ISO } from '@/lib/date';
import type { Meal } from '@/store/schema';
import { Block, Blank, Seg } from '@/ui/kit';
import { addMeal } from './AddMeal';
import { useFoodLists } from './data';
import { deal, pool, slotAt, SLOTS, type Diet } from './food';

const DIETS: { v: Diet; label: string }[] = [{ v: 'vegan', label: 'Vegan' }, { v: 'veg', label: 'Veg' }, { v: 'egg', label: 'Egg' }, { v: 'nonveg', label: 'Non-veg' }];
const DIET_KEY = 'saal-body-diet';

/** "What should I eat?": filter, then three at a time from a shuffled list. */
export function Picker({ date }: { date: ISO }) {
  const { ideas, state } = useFoodLists();
  const [slot, setSlot] = useState<Meal['slot']>(() => slotAt(Math.floor(nowMin() / 60)));
  const [diet, setDiet] = useState<Diet>(() => (localStorage.getItem(DIET_KEY) as Diet) || 'veg');
  const [mins, setMins] = useState(30);
  const [seed] = useState(() => Math.floor(Math.random() * 1e6)); const [round, setRound] = useState(0);
  const list = pool(ideas, { slot, diet, mins }); const three = deal(list, seed, round);
  return (
    <Block title="What should I eat?">
      <div className="stack">
        <div className="row wrap">
          <Seg label="Meal" value={slot} onChange={(v) => { setSlot(v); setRound(0); }} options={SLOTS.map((s) => ({ v: s.v, label: s.label }))} />
          <Seg label="Diet" value={diet} onChange={(v) => { setDiet(v); setRound(0); localStorage.setItem(DIET_KEY, v); }} options={DIETS} />
          <Seg label="Time you have" value={mins} onChange={(v) => { setMins(v); setRound(0); }} options={[{ v: 10, label: '10 min' }, { v: 20, label: '20 min' }, { v: 30, label: '30 min' }, { v: 90, label: 'Any' }]} />
        </div>
        {state === 'loading' && <p className="quiet" aria-busy="true">Fetching ideas.</p>}
        {state === 'error' && <p role="alert">The ideas list did not load. Check your connection and reload the page.</p>}
        {state === 'ready' && !three.length && <Blank>Nothing fits all three. Allow more time or loosen the diet.</Blank>}
        {three.length > 0 && <ul className="lines" aria-live="polite">{three.map((i) => (
          <li key={i.n}><span className="grow"><strong>{i.n}</strong><span className="quiet small body-block">{i.what}</span><span className="quiet tiny body-block">{i.mins} min, about {i.kcal} kcal, {i.p} g protein</span></span>
            <button type="button" className="btn" onClick={() => addMeal(date, slot, { name: i.n, kcal: i.kcal, p: i.p })} aria-label={`Add ${i.n} to this day`}>Add</button></li>
        ))}</ul>}
        {list.length > 3 && <div><button type="button" className="btn" onClick={() => setRound(round + 1)}>Not these</button></div>}
      </div>
    </Block>
  );
}

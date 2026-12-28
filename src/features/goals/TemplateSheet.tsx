import { isOn } from '@/lib/sections';
import { habitDays } from '@/lib/habitdays';
import { useEffect, useState } from 'react';
import { dueOf, short, make, today } from '@/lib/date';
import { act, put, uid, useSettings } from '@/store/store';
import { AREAS, areaOf, type Area } from '@/store/schema';
import { Blank, Sheet } from '@/ui/kit';
import type { G } from './goals.logic';

export interface Template { area: Area; title: string; hours: number; steps: string[]; habit: string; suits: string[] }

export function TemplateSheet({ year, start, onClose }: { year: number; start: Area; onClose: () => void }) {
  const [list, setList] = useState<Template[]>(); const [failed, setFailed] = useState(false); const [tries, setTries] = useState(0);
  const [area, setArea] = useState<Area>(start);
  const [pick, setPick] = useState<Template>();
  const [habit, setHabit] = useState(false);
  useEffect(() => { setFailed(false); import('@/data/goals.json').then((m) => setList(m.default as Template[]), () => setFailed(true)); }, [tries]);
  const habits = isOn(useSettings(), 'habits');
  const add = () => {
    if (!pick) return;
    act(habit ? 'Added the goal and its habit' : 'Added the goal', () => {
      put('goals', { title: pick.title, area: pick.area, year, due: dueOf(pick.title, today()), since: today(), order: Date.now(), steps: pick.steps.map((text) => ({ id: uid(), text })) } as Omit<G, 'id' | 'u'>);
      if (habit) put('habits', { name: pick.habit, ...habitDays(pick.habit), area: pick.area, slot: areaOf(pick.area).slot, since: today(), order: Date.now() });
    });
    onClose();
  };
  return (
    <Sheet title={pick ? pick.title : 'Start from a template'} onClose={onClose} foot={pick ? <><button type="button" className="btn" onClick={() => setPick(undefined)}>Back</button><button type="button" className="btn main" onClick={add}>Add this goal</button></> : undefined}>
      {pick ? <>
        <p className="quiet">About {pick.hours} {pick.hours === 1 ? 'hour' : 'hours'} a week. Due {short(dueOf(pick.title, today()))}. You can change every step after adding it.</p>
        <ul className="lines goals-preview">{pick.steps.map((s) => <li key={s}><i aria-hidden />{s}</li>)}</ul>
        {habits && <label className="row goals-check"><input type="checkbox" checked={habit} onChange={(e) => setHabit(e.target.checked)} />Also add the habit “{pick.habit}”</label>}
      </> : <>
        <div className="row wrap" role="group" aria-label="Area">{AREAS.map((a) => <button type="button" key={a.id} className="chip" aria-pressed={area === a.id} onClick={() => setArea(a.id)}>{a.name}</button>)}</div>
        {failed ? <Blank action={<button type="button" className="btn" onClick={() => setTries(tries + 1)}>Try again</button>}>The templates did not load. Check your connection and try again.</Blank>
          : !list ? <p className="quiet" aria-busy="true">Fetching templates</p>
            : <ul className="goals-templates">{list.filter((t) => t.area === area).map((t) => <li key={t.title}><button type="button" className="goals-template" onClick={() => { setPick(t); setHabit(false); }}><span>{t.title}</span><small className="quiet">{t.steps.length} steps, about {t.hours} h a week</small></button></li>)}</ul>}
      </>}
    </Sheet>
  );
}

import { clearSample, hasSample } from '@/data/sample';
import { YEAR } from '@/brand';
import { today } from '@/lib/date';
import { AREAS, areaOf, type MapNode } from '@/store/schema';
import { act, getAll, getSettings, put, setLog, setSettings, setTargets, uid } from '@/store/store';
import { type Answers, type Item, type Result } from './setup.logic';

/** Writes the chosen parts into the planner as one undoable step. Running it again never doubles a goal, habit or repeating plan. */
export function applySetup(r: Result, items: Item[], a: Answers) {
  const now = today(); const y = YEAR; let k = Date.now(); const low = (s: string) => s.toLowerCase(); const old = getSettings();
  act('Your planner is ready', () => {
    if (hasSample()) clearSample(); // the sample year steps aside for the real one
    setSettings({ ...r.settings, onboarded: 1, started: old.onboarded ? old.started : now, setup: { ...a }, ...(r.settings.cycle && old.cycle ? { cycle: { ...old.cycle, on: true } } : {}) });
    if (old.targets.bed === undefined) setTargets({ bed: a.bed, wake: a.wake }); // the day plan uses these even when sleep is not tracked
    if (a.weight && !Object.values(getAll('logs')).some((l) => l.kind === 'weight')) setLog(now, 'weight', { kg: a.weight });
    for (const { make: m } of items) {
      if (m.kind === 'target') setTargets(m.set);
      else if (m.kind === 'habit') { if (!getAll('habits').some((h) => !h.archived && low(h.name) === low(m.name))) put('habits', { name: m.name, tiny: m.tiny, days: m.days, per: m.per, area: m.area, slot: m.slot, order: k++, since: now }); }
      else if (m.kind === 'goal') { if (!getAll('goals').some((g) => !g.done && low(g.title) === low(m.title))) put('goals', { title: m.title, area: m.area, year: y, since: now, due: m.due, order: k++, steps: m.steps.map((text, i) => ({ id: `s${i}`, text })) }); }
      else if (m.kind === 'event') { if (!getAll('events').some((e) => low(e.title) === low(m.ev.title) && e.start === m.ev.start && e.repeat?.freq === m.ev.repeat?.freq && (m.ev.repeat || e.date === m.ev.date))) put('events', m.ev); }
      else if (m.kind === 'task') { if (!getAll('tasks').some((t) => low(t.title) === low(m.title))) put('tasks', { title: m.title, date: m.date, pri: m.pri, order: k++, goalId: m.goal ? getAll('goals').find((g) => !g.done && low(g.title) === low(m.goal!))?.id : undefined }); }
      else if (m.kind === 'budget') { const b = getAll('budgets').find((x) => x.cat === m.cat); put('budgets', { ...(b ? { id: b.id } : {}), cat: m.cat, limit: m.limit }); }
      else if (m.kind === 'pot') { if (!getAll('pots').some((p) => low(p.name) === low(m.name))) put('pots', { name: m.name, target: m.target, saved: 0, slot: 3, due: m.due }); }
      else {
        const node = (text: string, kids: MapNode[] = [], slot?: MapNode['slot']): MapNode => ({ id: uid(), text, kids, ...(slot ? { slot } : {}) }); const name = `My ${y}`;
        if (!getAll('maps').some((x) => x.title === name)) put('maps', { title: name, layout: 'radial', order: k++, root: node(name, AREAS.filter((x) => a.areas.includes(x.id)).map((x) => node(x.name, a.goals[x.id] ? [node(a.goals[x.id]!.title, a.goals[x.id]!.steps.map((s) => node(s)))] : [], areaOf(x.id).slot))) });
      }
    }
    if (r.scores) put('wheels', { id: now, date: now, scores: r.scores });
  });
}

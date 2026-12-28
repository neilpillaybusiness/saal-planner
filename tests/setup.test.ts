import { describe, expect, it } from 'vitest';
import goals from '@/data/goals.json';
import { blankAnswers, buildSetup, suggestGoals, suggestTrack, TRACK, type Answers, type Before, type GoalTemplate } from '@/features/setup/setup.logic';
import { AREAS } from '@/store/schema';
const T = '2027-02-10'; const money = (n: number) => `Rs ${n}`; const lib = goals as GoalTemplate[]; const run = (p: Partial<Answers>, t = T) => buildSetup({ ...blankAnswers(), ...p }, t, money);
const pick = (area: (typeof AREAS)[number]['id'], i = 0) => { const g = suggestGoals(lib, area, 5)[i]; return { title: g.title, steps: g.steps, habit: g.habit, hours: g.hours }; };
const events = (r: ReturnType<typeof run>) => r.items.flatMap((x) => (x.make.kind === 'event' ? [x.make.ev] : []));

describe('setup script', () => {
  it('turns goals into a goal, a first step, a habit and time that avoids working hours', () => {
    const r = run({ areas: ['growth', 'work'], goals: { growth: { title: 'Learn the piano', steps: ['Find a teacher'], habit: 'One scale', hours: 3 }, work: { title: 'Write the book', steps: ['Outline it'], habit: 'One line', hours: 4 } }, hours: 6, best: 'evening', from: 570, to: 1110 });
    expect(r.items.filter((x) => x.make.kind === 'goal')).toHaveLength(2); expect(r.items.filter((x) => x.make.kind === 'task').map((x) => x.title)).toEqual(['Find a teacher', 'Outline it']); expect(r.items.filter((x) => x.make.kind === 'habit').length).toBeGreaterThanOrEqual(2);
    for (const e of events(r).filter((e) => e.repeat?.freq === 'week' && e.start !== undefined)) for (const d of e.repeat!.days!) if ([1, 2, 3, 4, 5].includes(d)) expect(e.start! >= 1110 || e.end! <= 570, `${e.title} ${e.start}`).toBe(true);
  });
  it('works out sleep and water from the answers', () => {
    const r = run({ wake: 390, bed: 1350, weight: 70, active: 'some', track: ['sleep', 'water'] }); const set = Object.assign({}, ...r.items.flatMap((x) => (x.make.kind === 'target' ? [x.make.set] : [])));
    expect(set.sleep).toBe(7.75); expect(set.water).toBe(2300); expect(r.items.find((x) => x.title.includes('water'))!.why).toMatch(/^70 kg × 30 ml \+ 200 ml for moving\. With a heart or kidney condition/);
  });
  it('changes shape with what went wrong before', () => {
    const track = TRACK.map((t) => t.id); const g = { areas: ['body', 'mind', 'growth'] as Answers['areas'], goals: { body: pick('body'), mind: pick('mind'), growth: pick('growth') }, track };
    expect(run({ ...g, before: 'toomuch' }).settings.today).toHaveLength(5); expect(run({ ...g, before: 'toomuch' }).items.filter((x) => x.make.kind === 'habit').length).toBeLessThanOrEqual(2); expect(run({ ...g, before: 'first' }).settings.today!.length).toBeGreaterThan(8);
    expect(events(run({ ...g, before: 'forgot' })).some((e) => e.title === 'Open the planner')).toBe(true);
  });
  it('reads dates in plain words, repeats birthdays, and never loses one it cannot read', () => {
    const r = run({ dates: ['mum’s birthday 14 march', 'goa 12 to 18 feb', 'sort the garage'] }); const e = events(r);
    expect(e.find((x) => /birthday/.test(x.title))).toMatchObject({ date: '2027-03-14', repeat: { freq: 'year', every: 1 } }); expect(e.find((x) => /goa/i.test(x.title))).toMatchObject({ date: '2027-02-12', endDate: '2027-02-18' }); expect(r.items.some((x) => x.make.kind === 'task' && x.title === 'Sort the garage')).toBe(true);
  });
  it('plans only for 2027, whenever it is run', () => { for (const t of ['2026-12-27', '2027-06-30', '2028-02-01']) for (const e of events(run({ areas: ['body'], goals: { body: { title: 'Swim', steps: [], habit: '', hours: 3 } }, dates: ['trip 3 march', 'dentist 4 march 2028'] }, t))) expect(e.date.slice(0, 4), `${t} ${e.title}`).toBe('2027'); });
  it('hides what they did not choose and keeps what they did', () => { const r = run({ track: ['habits', 'money'] }); expect(r.settings.off).toContain('library'); expect(r.settings.off).not.toContain('money'); expect(r.settings.today).toEqual(['plan', 'tasks', 'ahead', 'habits', 'money']); });
  it('gives a usable planner to somebody who skips everything', () => { const r = run({}); expect(r.settings.today!.slice(0, 2)).toEqual(['plan', 'tasks']); expect(r.items.length).toBeGreaterThan(0); });
  it('suggests sensible trackers', () => { expect(suggestTrack(['money'], 'job')).toContain('money'); expect(suggestTrack(['body'], 'own')).toEqual(expect.arrayContaining(['water', 'sleep', 'move', 'work'])); });
  it('holds up over 600 random people', () => {
    let s = 7; const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647; const one = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
    for (let i = 0; i < 600; i++) {
      const areas = AREAS.map((a) => a.id).filter(() => rnd() < 0.35).slice(0, 3); const from = Math.floor(rnd() * 900); const a: Partial<Answers> = { areas, goals: Object.fromEntries(areas.filter(() => rnd() < 0.8).map((x) => [x, pick(x, Math.floor(rnd() * 4))])), wake: Math.floor(rnd() * 1440), bed: Math.floor(rnd() * 1440), job: one(['job', 'own', 'creator', 'study', 'home']), days: [0, 1, 2, 3, 4, 5, 6].filter(() => rnd() < 0.7), from, to: from + 480, hours: 1 + Math.floor(rnd() * 20), best: one(['morning', 'midday', 'evening']), track: TRACK.map((t) => t.id).filter(() => rnd() < 0.5), weight: rnd() < 0.5 ? 30 + rnd() * 150 : undefined, active: one(['little', 'some', 'lots']), income: rnd() < 0.5 ? Math.floor(rnd() * 300000) : undefined, saveFor: rnd() < 0.5 ? 'A trip' : '', saveAmount: rnd() < 0.7 ? 50000 : undefined, saveBy: rnd() < 0.5 ? '2027-11-01' : undefined, before: one<Before>(['first', 'toomuch', 'forgot', 'guilt', 'life']) };
      const r = run(a, one(['2027-01-01', '2027-06-30', '2026-12-31'])); const words = JSON.stringify(r); expect(words).not.toMatch(/NaN|undefined|Infinity|—|!/); expect(new Set(r.items.map((x) => x.id)).size).toBe(r.items.length);
      for (const e of events(r)) if (e.start !== undefined) { expect(e.start).toBeGreaterThanOrEqual(0); expect(e.end!).toBeGreaterThan(e.start); expect(e.end!).toBeLessThan(1440); }
    }
  });
});

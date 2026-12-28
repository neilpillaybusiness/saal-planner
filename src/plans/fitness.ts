import { define, one, many, numQ, opts, clamp, d1, big, roundTo, at, cap, join, dayNames, spread, moves, keep, rank, score } from './shared';
import { list, num, str, type Answers, type Ctx, type Figure, type Move, type Option, type PlanResult, type Question } from './types';

const RACE: Record<string, { name: string; km: string; peak: number; long: number; weeks: number; longNow: number }> = {
  run5k: { name: '5k', km: '5', peak: 100, long: 40, weeks: 10, longNow: 20 },
  run10k: { name: '10k', km: '10', peak: 160, long: 70, weeks: 14, longNow: 30 },
  half: { name: 'half marathon', km: '21.1', peak: 230, long: 120, weeks: 20, longNow: 40 },
};

const questions: Question[] = [
  one('aim', 'What are you after?', opts(['fat', 'Lose fat'], ['muscle', 'Build muscle'], ['strong', 'Get stronger'], ['stamina', 'More stamina'], ['move', 'Just move more'], ['stiff', 'Feel less stiff'], ['run5k', 'Run a 5k'], ['run10k', 'Run a 10k'], ['half', 'Run a half marathon'])),
  numQ('weeks', 'How many weeks until the run?', 4, 52, { unit: 'weeks', optional: true, when: (a) => str(a, 'aim') in RACE }),
  numQ('days', 'Days a week you can really do this', 1, 6, { unit: 'days' }),
  one('mins', 'Time per session', opts(['20', '20 minutes'], ['30', '30 minutes'], ['45', '45 minutes'], ['60', 'An hour'])),
  one('place', 'Where will it happen?', opts(['gym', 'A gym'], ['kit', 'Home, with dumbbells or bands'], ['none', 'Home, with nothing'], ['out', 'Outdoors and parks'])),
  one('exp', 'Where are you starting from?', opts(['new', 'New, or back after a long gap'], ['some', 'On and off'], ['regular', 'Training regularly for a year or more'])),
  many('cond', 'Does any of this apply?', opts(['heart', 'Heart condition or high blood pressure'], ['pregnant', 'Pregnant or recently gave birth'], ['injury', 'A current injury'], ['none', 'None of these'])),
  many('sore', 'Any sore joints?', opts(['knees', 'Knees'], ['back', 'Lower back'], ['shoulders', 'Shoulders'], ['none', 'None'])),
  one('time', 'When suits you?', opts(['morning', 'Early morning'], ['lunch', 'Middle of the day'], ['evening', 'Evening'])),
  many('hate', 'What would you rather not do?', opts(['running', 'Running'], ['gym', 'Going to a gym'], ['jumping', 'Jumping about'], ['groups', 'Classes and groups'], ['none', 'Nothing in particular'])),
  numQ('age', 'Age', 13, 95, { unit: 'years', optional: true }),
  one('sex', 'Sex', opts(['f', 'Female'], ['m', 'Male']), { optional: true }),
  numQ('height', 'Height', 120, 220, { unit: 'cm', optional: true }),
  numQ('weight', 'Weight', 30, 250, { unit: 'kg', optional: true, preset: (c) => c.avg.weight }),
];

export const maxHr = (age: number) => Math.round(208 - 0.7 * age);

/** Weekly running minutes: up 10% at most, an easier fourth week, a lighter final week. */
export function runBuild(start: number, peak: number, weeks: number): number[] {
  const out: number[] = [];
  let top = start;
  for (let w = 1; w <= weeks; w++) {
    if (w === weeks && weeks > 2) out.push(Math.floor(top * 0.6));
    else if (w % 4 === 0) out.push(Math.floor(top * 0.8));
    else {
      if (w > 1) top = Math.min(peak, Math.floor(top * 1.1));
      out.push(top);
    }
  }
  return out;
}

/** Weeks needed before a plan may promise a finish. Couch to 5K is nine weeks for a beginner (NHS, 2023). */
const NEED: Record<string, Record<string, number>> = { run5k: { new: 9, some: 6, regular: 4 }, run10k: { new: 18, some: 10, regular: 8 }, half: { new: 30, some: 16, regular: 12 } };
function raceReady(f: { aim: string; exp: string; weeks?: number; days: number; mins: number; age?: number }) {
  const half = f.aim === 'half';
  return (f.weeks ?? 0) >= (NEED[f.aim]?.[f.exp] ?? 0) && f.days >= (half ? 3 : 2) && f.mins >= (half ? 45 : f.aim === 'run10k' ? 30 : 20) && !(half && f.age !== undefined && f.age < 18);
}

export const stepNext = (now: number, ceiling: number) => (now >= ceiling ? roundTo(now, 500) : Math.min(ceiling, roundTo(now + 1000, 500)));

function facts(a: Answers, ctx: Ctx) {
  const cond = list(a, 'cond'), sore = list(a, 'sore'), hate = list(a, 'hate');
  const aim = str(a, 'aim', 'move');
  const exp = str(a, 'exp', 'new');
  const gentle = cond.some((c) => c === 'heart' || c === 'pregnant' || c === 'injury');
  const chosen = str(a, 'place', 'none');
  const place = chosen === 'gym' && hate.includes('gym') ? 'none' : chosen;
  const kg = num(a, 'weight') || undefined, cm = num(a, 'height') || undefined;
  const bmi = kg && cm ? kg / (cm / 100) ** 2 : undefined;
  const age = num(a, 'age') || undefined;
  const days = num(a, 'days', 3);
  return {
    aim, exp, gentle, cond, sore, hate, place, kg, age, bmi, days, sex: str(a, 'sex'),
    mins: Number(str(a, 'mins', '30')),
    time: str(a, 'time', 'evening'),
    lowImpact: sore.includes('knees') || hate.includes('jumping') || (bmi !== undefined && bmi >= 30) || (age !== undefined && age >= 60),
    race: RACE[aim], weeks: num(a, 'weeks') || RACE[aim]?.weeks,
    steps: ctx.avg.steps ? Math.round(ctx.avg.steps) : undefined,
    start: str(a, 'time') === 'morning' ? 420 : str(a, 'time') === 'lunch' ? 750 : 1110,
    sets: exp === 'new' ? 2 : 3,
  };
}
type F = ReturnType<typeof facts>;

type Ex = { m: 'Legs' | 'Push' | 'Pull' | 'Hips' | 'Core'; n: string };
/** Six movement patterns, swapped for the kit and the sore joint. */
export function exercises(f: Pick<F, 'place' | 'sore' | 'mins' | 'lowImpact'>): Ex[] {
  const g = f.place === 'gym', k = f.place === 'kit', o = f.place === 'out';
  const has = (j: string) => f.sore.includes(j);
  const all: Ex[] = [
    { m: 'Legs', n: has('knees') ? 'sit to stand from a high chair' : g ? 'leg press or goblet squat' : k ? 'goblet squat' : 'bodyweight squat' },
    { m: 'Push', n: has('shoulders') ? 'wall or incline push-up' : g ? 'dumbbell chest press' : k ? 'floor press' : o ? 'bench push-up' : 'push-up, on knees if needed' },
    { m: 'Pull', n: g ? 'cable or machine row' : k ? 'one-arm row' : o ? 'low bar row' : 'row with a loaded backpack' },
    { m: 'Hips', n: has('back') ? 'glute bridge' : g || k ? 'Romanian deadlift' : 'single-leg glute bridge' },
    { m: 'Core', n: has('back') ? 'bird dog' : 'dead bug or plank' },
    { m: 'Legs', n: has('knees') ? 'side-lying leg raise' : o ? 'step-up on a bench' : 'split squat' },
    { m: 'Push', n: has('shoulders') ? 'band pull-apart' : g || k ? 'seated shoulder press' : 'pike push-up' },
  ];
  return all.slice(0, f.mins <= 20 ? 4 : f.mins <= 30 ? 5 : f.mins <= 45 ? 6 : 7);
}

const session = (title: string, days: number[], f: F, mins = f.mins): Move['add'] => ({ kind: 'event', title, days, start: f.start, mins, cat: 'health' });
const workoutsTarget = (n: number): Move['add'] => ({ kind: 'target', key: 'workouts', value: n, label: `${n} workouts a week` });

function common(f: F, ctx: Ctx) {
  const next = f.steps !== undefined ? stepNext(f.steps, f.aim === 'fat' || f.aim === 'move' ? 10000 : 8000) : undefined;
  const steps: Move = next !== undefined
    ? { title: `Walk to ${big(next)} steps a day`, detail: f.steps! >= next - 250 ? `You average ${big(f.steps!)} already. Hold it.` : `You average ${big(f.steps!)} now. Add a 10 minute walk after one meal.`, because: 'Your logs show your current average', add: { kind: 'target', key: 'steps', value: next, label: `${big(next)} steps` } }
    : { title: 'Find your step average', detail: 'Count steps for one normal week, then add 1,000 a day to whatever you find.', add: { kind: 'task', title: 'Note daily steps for one week', inDays: 7, pri: 3 } };
  const tiny: Move = { title: 'A five minute version for bad days', detail: 'Shoes on, five minutes, stop if you like. It still counts.', add: { kind: 'habit', name: 'Move for five minutes', tiny: 'Put your shoes on', area: 'body', slot: 1 } };
  const sleepMove: Move = { title: 'Sleep and rest are part of it', detail: `${f.days >= 5 ? 'Keep at least one full day off. ' : ''}Sore is normal for a day or two. Sharp pain or swelling means stop.` };
  const joints: Move | false = f.sore.some((s) => s !== 'none') && { title: `Look after your ${join(f.sore.filter((s) => s !== 'none').map((s) => (s === 'back' ? 'lower back' : s)))}`, detail: 'Work in a range that does not hurt and go slowly on the way down. See a doctor or physiotherapist if it is no better after two weeks, is getting worse or stops normal life. A hot, swollen joint or a fever needs urgent care the same day.', because: 'You said a joint is sore' };
  /* 65 and over: strength, balance and flexibility on 2 days a week (NHS, 2024). */
  const bone: Move | false = f.age !== undefined && f.age >= 65
    ? { title: 'Balance work twice a week', detail: 'Stand on one leg by a counter, walk heel to toe, rise from a chair slowly. Keep something steady in reach.', because: `You said you are ${f.age}`, add: { kind: 'habit', name: 'Balance practice', per: 2, area: 'body', slot: 1 } }
    : f.age !== undefined && f.age >= 45 && (f.sex === 'f'
    ? { title: 'Keep the strength work, for your bones', detail: `Loading muscle helps bone density, which matters more after 45.${f.lowImpact ? '' : ' Short hops or brisk stair climbs help too.'}`, because: `You said you are ${f.age}` }
    : { title: 'Get blood pressure checked', detail: 'Worth doing before building up, and once a year after.', because: `You said you are ${f.age}`, add: { kind: 'task', title: 'Check blood pressure', inDays: 14, pri: 2 } });
  return { steps, tiny, sleepMove, joints, bone, when: f.time === 'morning' ? 'early mornings' : f.time === 'lunch' ? 'the middle of the day' : 'evenings', ctx };
}

function hrFigure(f: F): Figure | false {
  /* The formula was drawn from adults (Tanaka, 2001). */
  if (f.age === undefined || f.age < 18 || f.gentle) return false;
  const max = maxHr(f.age);
  return { label: 'Easy effort heart rate', value: `${Math.round(max * 0.6)} to ${Math.round(max * 0.7)} bpm`, how: `208 − 0.7 × ${f.age} = ${max} top rate, then 60 to 70% of it. An estimate, so also check you can still talk` };
}

/** The lifting days, each with its own list, so the set counts match what is written. */
export function liftSessions(f: Pick<F, 'place' | 'sore' | 'mins' | 'lowImpact' | 'exp'>, days: number[]) {
  const base = exercises({ ...f, mins: 60 });
  const [squat, press, row, hinge, core, single, overhead] = base;
  const g = f.place === 'gym', kit = g || f.place === 'kit', sh = f.sore.includes('shoulders');
  const ex = (m: Ex['m'], n: string): Ex => ({ m, n });
  const incline = ex('Push', sh ? 'slow wall press' : kit ? 'incline press' : 'slow push-up');
  const triceps = ex('Push', kit ? 'triceps extension' : 'bench or chair dip, shallow');
  const pulldown = ex('Pull', g ? 'lat pulldown' : kit ? 'band or dumbbell pullover' : 'towel row in a doorway');
  const curl = ex('Pull', kit ? 'biceps curl' : 'backpack curl');
  const rear = ex('Pull', kit ? 'rear shoulder fly' : 'face-down Y raise');
  const calf = ex('Legs', 'calf raise');
  const curlLeg = ex('Hips', g ? 'leg curl' : 'sliding leg curl');
  const count = f.mins <= 20 ? 3 : f.mins <= 30 ? 4 : f.mins <= 45 ? 5 : 6;
  const plan: [string, Ex[]][] =
    f.exp !== 'new' && days.length >= 5 ? [['Push day', [press, overhead, incline, triceps, core]], ['Pull day', [row, pulldown, rear, curl, core]], ['Leg day', [squat, hinge, single, curlLeg, calf, core]],
      ...(days.length === 5 ? [['Upper body', [press, row, overhead, pulldown, curl, triceps]], ['Lower body', [squat, hinge, single, calf, core, curlLeg]]] as [string, Ex[]][] : [])]
      : f.exp !== 'new' && days.length === 4 ? [['Upper body', [press, row, overhead, pulldown, curl, triceps]], ['Lower body', [squat, hinge, single, calf, core, curlLeg]]]
        : [['Full body A', exercises(f)], ['Full body B', [hinge, row, squat, press, single, overhead, core].slice(0, exercises(f).length)]];
  return plan.map(([name, list_], i) => ({ name, days: days.filter((_, j) => j % plan.length === i), ex: list_.slice(0, name.startsWith('Full') ? list_.length : count) })).filter((x) => x.days.length);
}

export function weekVolume(sessions: { days: number[]; ex: Ex[] }[], sets: number) {
  const out: Record<Ex['m'], number> = { Legs: 0, Push: 0, Pull: 0, Hips: 0, Core: 0 };
  for (const x of sessions) for (const e of x.ex) out[e.m] += sets * x.days.length;
  return out;
}

function mainPlan(f: F, ctx: Ctx, c: ReturnType<typeof common>): Option {
  const usable = f.exp === 'new' ? Math.min(f.days, 4) : f.days;
  if (f.race) return runPlan(f, ctx, c);
  if (f.aim === 'stiff' || f.aim === 'move') return dailyShort(f, ctx, c);
  const cardioDays = usable < 2 ? 0 : f.aim === 'stamina' ? Math.min(3, Math.max(1, usable - 1)) : f.aim === 'fat' ? Math.floor(usable / 2) : usable >= 4 && f.exp === 'new' ? 1 : 0;
  const strengthDays = Math.max(1, usable - cardioDays);
  const all = spread(usable);
  const cardio = all.filter((_, i) => i % 2 === 1).concat(all.filter((_, i) => i % 2 === 0).reverse()).slice(0, cardioDays);
  const lift = all.filter((d) => !cardio.includes(d)).slice(0, strengthDays);
  const sessions = liftSessions(f, lift);
  const vol = weekVolume(sessions, f.sets);
  const cardioName = f.hate.includes('running') || f.lowImpact ? 'brisk walking, cycling or swimming' : 'easy jogging or cycling';
  const nameByAim: Record<string, string> = { fat: 'Strength plus easy cardio', muscle: 'Muscle building week', strong: 'Get stronger week', stamina: 'Stamina week' };
  return {
    id: `main-${f.aim}`, name: nameByAim[f.aim] ?? 'Your week', fits: `Uses the ${usable === 1 ? 'one day' : `${usable} days`} you have, built around your aim.`,
    score: score(60, [[f.days >= 3, 14], [f.exp !== 'new', 8], [f.mins >= 45, 8], [f.days <= 2, -12], [f.place === 'gym' && (f.aim === 'muscle' || f.aim === 'strong'), 8]]),
    summary: `${lift.length} strength ${lift.length === 1 ? 'session' : 'sessions'}${cardio.length ? ` and ${cardio.length} of ${cardioName}` : ''}, ${f.mins} minutes each, with rest days between where the week allows.`,
    figures: keep<Figure>(
      { label: 'Sessions a week', value: `${usable}`, how: usable < f.days ? `you offered ${f.days}, and 4 is plenty while starting` : `${lift.length} strength + ${cardio.length} cardio` },
      { label: 'Minutes a week', value: `${usable * f.mins}`, how: `${usable} × ${f.mins}` },
      { label: 'Leg and hip sets a week', value: `${vol.Legs + vol.Hips}`, how: join(sessions.map((x) => ({ x, n: x.ex.filter((e) => e.m === 'Legs' || e.m === 'Hips').length })).filter((l) => l.n).map(({ x, n }) => `${n * f.sets * x.days.length} on ${x.name.toLowerCase()} (${n} moves × ${f.sets} sets${x.days.length > 1 ? ` × ${x.days.length} days` : ''})`)) },
      { label: 'Push, pull and core sets', value: `${vol.Push} / ${vol.Pull} / ${vol.Core}`, how: `each move in the sessions below × ${f.sets} sets × the days it appears` },
      hrFigure(f),
    ),
    moves: moves(
      ...sessions.map((x): Move => ({ title: `${x.name}: ${dayNames(x.days)} at ${at(f.start, ctx)}`, detail: `${cap(join(x.ex.map((e) => e.n)))}. ${f.sets} sets of 8 to 12 each.`, add: session(x.name, x.days, f) })),
      cardio.length > 0 && { title: `Cardio: ${dayNames(cardio)}`, detail: `${f.mins} minutes of ${cardioName}, at a pace where you can talk.`, because: f.hate.includes('running') ? 'You said you would rather not run' : f.lowImpact ? 'This keeps the load on your joints low' : undefined, add: session('Easy cardio', cardio, f) },
      { title: 'How to progress', detail: 'When every set reaches 12 with good form, make it harder: a little more weight, a slower lowering or a tougher version, and go back to 8.' },
      c.joints, c.steps, c.bone,
      { title: 'Set the weekly number', detail: `${usable} sessions. A missed one moves to the next free day, it does not double up.`, because: `You said ${f.days} days, and picked ${c.when}`, add: workoutsTarget(usable) },
      c.tiny, c.sleepMove,
    ),
    stages: [{ when: 'Weeks 1 and 2', what: 'Learn the moves. Stop with three reps still in you.' }, { when: 'Weeks 3 to 6', what: 'Add reps, then load. Two reps in reserve.' }, { when: 'Week 7', what: 'An easier week: one set less.' }, { when: 'Weeks 8 to 12', what: 'Build again, then compare with week 1.' }],
  };
}

function runPlan(f: F, ctx: Ctx, c: ReturnType<typeof common>): Option {
  const r = f.race!, weeks = f.weeks!;
  const ready = raceReady(f);
  const runs = clamp(Math.min(f.days, f.aim === 'half' ? 4 : 3), 1, 4);
  const each = ready ? r.longNow * (f.exp === 'new' ? 0.9 : f.exp === 'some' ? 1 : 1.3) : Math.min(f.mins, f.exp === 'new' ? 20 : 30);
  const start = Math.round(ready ? Math.max(40, each * runs) : each * runs);
  /* Without enough time or days, no run goes past the session they offered. */
  const build = runBuild(start, ready ? Math.max(start, r.peak) : Math.max(start, Math.min(r.peak, runs * f.mins)), weeks);
  const top = Math.max(...build);
  const firstLong = !ready ? each : runs === 1 ? Math.min(start, r.long) : roundTo((start / runs) * 1.2, 5);
  const easyMins = !ready ? each : runs > 1 ? Math.min(f.mins, Math.max(10, roundTo((start - firstLong) / (runs - 1), 5))) : 0;
  const longTop = !ready ? Math.max(each, Math.min(f.mins, Math.round(top / runs))) : Math.max(firstLong, Math.min(r.long, Math.round(top * (runs === 1 ? 1 : runs === 2 ? 0.55 : 0.45))));
  const times = runs === 1 ? 'once' : runs === 2 ? 'twice' : `${runs} times`;
  const all = spread(Math.max(1, f.days));
  const runDays = (f.days >= 4 ? spread(runs) : all.slice(0, runs));
  const longDay = runDays.includes(6) ? 6 : runDays[runDays.length - 1];
  const easyDays = runDays.filter((d) => d !== longDay);
  const strong = f.days > runs ? [0, 1, 2, 3, 4, 5, 6].filter((d) => !runDays.includes(d) && d !== 0).slice(0, 1) : [];
  const short = ready && top < r.peak * 0.9;
  const stageEnds = [...new Set([Math.ceil(weeks / 3), Math.ceil((weeks * 2) / 3), weeks - 1, weeks])].filter((w) => w > 0);
  let from = 1;
  const stages = stageEnds.map((w) => {
    const slice = build.slice(from - 1, w);
    const label = from === w ? `Week ${w}` : `Weeks ${from} to ${w}`;
    from = w + 1;
    return { when: label, what: w === weeks ? `Lighter week, about ${slice[slice.length - 1]} minutes${ready ? `, then the ${r.name}` : ''}.` : `Running ${slice[0]} to ${Math.max(...slice)} minutes a week${w >= 4 ? ', with every fourth week easier' : ''}.` };
  });
  const ex = exercises({ ...f, mins: 20 });
  return {
    id: `run-${f.aim}`, name: ready ? `Build to the ${r.name}` : `Start running, towards a ${r.name}`, fits: ready ? `For a ${r.name} in ${weeks} weeks, with each new biggest week no more than 10% up.` : `A running base first. A ${r.name} can follow when you are ready.`,
    score: score(70, [[weeks >= r.weeks, 12], [f.days >= 3, 10], [f.hate.includes('running'), -25], [f.days < 2, -18], [short, -10], [f.sore.includes('knees'), -8]]),
    summary: ready ? `${runs === 1 ? 'One run' : `${runs} runs`} a week, mostly easy${f.exp === 'new' ? ', starting with run and walk' : ''}. One is longer.${short ? ` The date is tight for this distance, so aim to finish rather than race it.` : ''}` : `${runs === 1 ? 'One run and walk' : `${runs} runs and walks`} a week. Your answers do not leave room to promise a ${r.name} in ${weeks} weeks, so this builds the habit first.`,
    figures: keep<Figure>(
      { label: 'First week', value: `${start} minutes`, how: `${runs} × about ${Math.round(start / runs)} minutes, running or run and walk, sized for someone ${f.exp === 'new' ? 'starting out' : f.exp === 'some' ? 'who trains now and then' : 'already training'}` },
      { label: 'Biggest week', value: `${top} minutes`, how: `from ${start}, a new high at most 10% above the last, every fourth week at 80%, over ${weeks} weeks` },
      { label: 'Longest single run', value: `${longTop} minutes`, how: !ready ? `no longer than the ${f.mins} minutes you offered` : `about ${runs === 1 ? 100 : runs === 2 ? 55 : 45}% of the ${top} minute week, capped at ${r.long}${longTop > f.mins ? `, longer than your usual ${f.mins}` : ''}` },
      ready ? { label: 'Race distance', value: `${r.km} km`, how: 'run or run and walk it, both count' } : { label: 'Runs a week', value: `${runs}`, how: `from the ${f.days} ${f.days === 1 ? 'day' : 'days'} you offered` },
      hrFigure(f),
    ),
    moves: moves(
      { title: `${ready ? 'Long run' : 'Run and walk'}: ${dayNames([longDay])} at ${at(f.start, ctx)}`, detail: `Start near ${firstLong} minutes and grow toward ${longTop}. Slow enough to chat.${!ready && f.exp === 'new' ? ' Alternate 1 minute running with 90 seconds walking.' : ''}`, add: session(ready ? 'Long run' : 'Run and walk', [longDay], f, clamp(firstLong, 15, 180)) },
      easyDays.length > 0 && { title: `Easy runs: ${dayNames(easyDays)} at ${at(f.start, ctx)}`, detail: `About ${easyMins} minutes each to begin. ${f.exp === 'new' ? 'Alternate 1 minute running with 90 seconds walking, and lengthen the running slowly.' : 'Relaxed pace. Finish feeling you could go on.'}`, because: `You said ${f.days} ${f.days === 1 ? 'day' : 'days'} a week`, add: session('Easy run', easyDays, f, easyMins) },
      strong.length > 0 && { title: `Strength: ${dayNames(strong)}`, detail: `${cap(join(ex.map((e) => e.n)))}. ${f.sets} sets. It keeps legs and hips holding up.`, add: session('Strength for running', strong, f, Math.min(25, f.mins)) },
      { title: 'Build slowly', detail: 'Each new biggest week is at most 10% above the last biggest one. If a week felt rough, repeat it instead of moving on.' },
      { title: 'Shoes that fit, not ones that are new on race day', detail: 'Break them in over a few weeks.', add: { kind: 'task', title: 'Sort out running shoes', inDays: 5, pri: 2 } },
      ready
        ? { title: `Make the ${r.name} a goal`, detail: 'Enter an event if one is near. A date keeps the plan honest.', add: { kind: 'goal', title: `Finish a ${r.name}`, area: 'body', steps: [`Run ${times} in one week`, `Run ${Math.round(longTop / 2)} minutes without stopping`, `Reach a ${longTop} minute long run`, `Complete the ${r.km} km`], metric: { unit: 'minutes in long run', from: firstLong, to: longTop } } }
        : { title: 'Make a running base the goal', detail: 'Pick an event date only once these runs feel comfortable.', add: { kind: 'goal', title: 'Build a running base', area: 'body', steps: [`Run or walk ${times} in one week`, `Keep it up for four weeks`, `Manage ${longTop} minutes of run and walk`, `Choose a ${r.name} date`] } },
      c.joints, c.bone, { title: 'Set the weekly number', detail: 'Missed runs are skipped, not stacked.', add: workoutsTarget(runs + strong.length) }, c.tiny,
    ),
    stages,
  };
}

function minimum(f: F, ctx: Ctx, c: ReturnType<typeof common>): Option {
  const days = f.days >= 2 ? [2, 5] : [3];
  const ex = exercises({ ...f, mins: Math.min(30, f.mins) });
  const mins = Math.min(30, f.mins);
  return {
    id: 'minimum', name: f.days === 1 ? 'One solid day' : 'Two-day minimum', fits: 'Busy weeks. The least that still moves you forward.',
    score: score(48, [[f.days <= 2, 32], [f.mins <= 20, 10], [f.exp === 'new', 8], [f.days >= 4, -8], [f.race, -20], [f.aim === 'stiff', -10], [f.aim === 'strong', 8]]),
    summary: `${days.length === 1 ? 'One full-body session' : 'Two full-body sessions'} of ${mins} minutes, plus walking. Easy to keep in a bad month.`,
    figures: keep<Figure>(
      { label: 'Time a week', value: `${days.length * mins} minutes`, how: `${days.length} × ${mins}` },
      { label: 'Sets per session', value: `${ex.length * f.sets}`, how: `${ex.length} moves × ${f.sets} sets` },
      { label: 'Leg and hip sets a week', value: `${ex.filter((e) => e.m === 'Legs' || e.m === 'Hips').length * f.sets * days.length}`, how: `leg and hip moves × ${f.sets} × ${days.length}` },
      hrFigure(f),
    ),
    moves: moves(
      { title: `Full body: ${dayNames(days)} at ${at(f.start, ctx)}`, detail: `${cap(join(ex.map((e) => e.n)))}. ${f.sets} sets of 8 to 12.`, because: `You picked ${c.when}`, add: session('Full body', days, f, mins) },
      { title: 'One thing to beat', detail: 'Write down reps. Next time, add one somewhere.' },
      c.steps,
      { title: 'A weekend walk', detail: 'Thirty minutes or more, somewhere you like.', add: f.days > days.length ? { kind: 'event', title: 'Long walk', days: [0], start: f.time === 'evening' ? 1050 : 480, mins: 40, cat: 'health' } : undefined },
      c.joints, c.bone,
      { title: 'Set the weekly number', detail: 'Anything beyond this is a bonus.', add: workoutsTarget(days.length) },
      c.tiny,
    ),
  };
}

function homeOnly(f: F, ctx: Ctx, c: ReturnType<typeof common>): Option {
  const h = { ...f, place: f.place === 'kit' ? 'kit' : 'none', mins: Math.min(30, f.mins) } as F;
  const days = spread(Math.min(3, f.days));
  const ex = exercises(h);
  const rounds = f.exp === 'new' ? 2 : 3;
  /* One minute a move, plus five minutes to warm up and five to cool down. */
  const took = Math.min(h.mins, ex.length * rounds + 10);
  return {
    id: 'home', name: 'Home circuit', fits: 'No travel and no fee. A mat and a bit of floor.',
    score: score(40, [[f.place === 'none' || f.place === 'kit', 24], [f.hate.includes('gym'), 22], [f.mins <= 30, 8], [f.aim === 'fat', 8], [f.aim === 'muscle' && f.exp === 'regular', -18], [f.race, -15]]),
    summary: `${days.length} short ${days.length === 1 ? 'circuit' : 'circuits'} a week at home, about ${took} minutes each.`,
    figures: keep<Figure>(
      { label: 'Time a week', value: `${days.length * took} minutes`, how: `${days.length} × ${took}, made of ${ex.length} one-minute moves × ${rounds} rounds plus warm up and cool down` },
      { label: 'Rounds', value: `${rounds}`, how: `${ex.length} moves a round, ${f.exp === 'new' ? 'two rounds while starting' : 'three rounds'}` },
      { label: 'Cost', value: 'Nothing extra', how: h.place === 'kit' ? 'uses the kit you already have' : 'bodyweight and a backpack' },
      hrFigure(f),
    ),
    moves: moves(
      { title: `Circuit: ${dayNames(days)} at ${at(f.start, ctx)}`, detail: `${cap(join(ex.map((e) => e.n)))}. 40 seconds each, 20 seconds rest, ${rounds} rounds, with five minutes of warm up before and cool down after.`, because: f.hate.includes('gym') ? 'You said you would rather skip the gym' : undefined, add: session('Home circuit', days, h, took) },
      { title: 'Clear a spot and leave the mat out', detail: 'Setup you have to do is a reason to skip.', add: { kind: 'task', title: 'Set up a corner for exercise', inDays: 1, pri: 2 } },
      { title: 'Make it harder without buying anything', detail: 'Slower lowering, a pause at the bottom, one leg at a time, a heavier backpack.' },
      c.steps, c.joints, c.bone,
      { title: 'Set the weekly number', detail: 'Count rounds finished, not how it felt.', add: workoutsTarget(days.length) },
      c.tiny, c.sleepMove,
    ),
  };
}

function sport(f: F, ctx: Ctx, c: ReturnType<typeof common>): Option {
  const solo = f.hate.includes('groups');
  const days = spread(Math.min(2, f.days));
  const what = solo ? (f.lowImpact ? 'swimming or cycling' : f.hate.includes('running') ? 'cycling or swimming' : 'swimming, cycling or a solo run') : f.lowImpact ? 'aqua, dance or yoga classes' : 'badminton, a dance class or a weekend side';
  return {
    id: 'sport', name: solo ? 'A sport on your own' : 'Sport or class', fits: 'You keep going when it is fun and has a fixed time.',
    score: score(38, [[f.aim === 'stamina', 22], [f.aim === 'move', 18], [f.aim === 'fat', 12], [f.exp === 'some', 8], [!solo, 8], [solo, -10], [f.aim === 'strong', -20], [f.aim === 'muscle', -20], [f.mins >= 45, 10]]),
    summary: `${days.length === 1 ? 'One fixed session' : 'Two fixed sessions'} of ${what}, plus a few squats and push-ups so strength is not lost.`,
    figures: keep<Figure>(
      { label: 'Fixed sessions', value: `${days.length}`, how: `${days.length} of your ${f.days} available days` },
      { label: 'Active time a week', value: `${days.length * f.mins + 20} minutes`, how: `${days.length} × ${f.mins}, plus 2 × 10 minutes of strength` },
      /* 5 to 18: 60 minutes a day on average. Adults: 150 moderate minutes a week (NHS, 2024). */
      f.age !== undefined && f.age < 18
        ? { label: 'Health guideline', value: '60 minutes a day', how: 'the figure for ages 5 to 18, averaged over the week, moderate effort or harder' }
        : { label: 'Health guideline', value: '150 minutes', how: `the adult weekly figure for moderate activity, such as brisk walking${f.age === undefined ? '. Under 18s need about 60 minutes a day' : ''}` },
      hrFigure(f),
    ),
    moves: moves(
      { title: 'Choose one and book the first go', detail: `Try ${what}. Pick the one that is closest to home.`, because: solo ? 'You said you would rather not do groups' : undefined, add: { kind: 'task', title: 'Book a first session', inDays: 4, pri: 1 } },
      { title: `Play: ${dayNames(days)} at ${at(f.start, ctx)}`, detail: 'The same days every week, so it stops being a decision.', add: session(solo ? 'Swim or ride' : 'Sport or class', days, f) },
      { title: 'Ten minutes of strength, twice a week', detail: `${cap(join(exercises({ ...f, mins: 20 }).map((e) => e.n)))}.`, add: { kind: 'habit', name: 'Ten minutes of strength', per: 2, area: 'body', slot: 1 } },
      c.steps, c.joints, c.bone,
      { title: 'Set the weekly number', detail: `${days.length === 1 ? 'One' : 'Two'} booked, anything extra is welcome.`, add: workoutsTarget(days.length) },
      c.tiny,
    ),
  };
}

function dailyShort(f: F, ctx: Ctx, c: ReturnType<typeof common>): Option {
  const mins = f.mins <= 20 ? 10 : 15;
  const stiff = f.aim === 'stiff';
  const days = spread(f.days);
  return {
    id: 'daily', name: stiff ? 'Loosen up often' : 'Little and often', fits: 'You want a small thing most days more than a long thing now and then.',
    score: score(36, [[stiff, 45], [f.aim === 'move', 38], [f.days >= 5, 14], [f.mins <= 20, 14], [f.exp === 'new', 6], [f.sore.includes('back'), 6], [f.aim === 'muscle', -18], [f.race, -25]]),
    summary: `${mins} minutes of ${stiff ? 'mobility' : 'walking and simple strength'}, ${dayNames(days)}.`,
    figures: keep<Figure>(
      { label: 'Time a week', value: `${mins * days.length} minutes`, how: `${mins} × ${days.length}` },
      { label: 'Days', value: `${days.length}`, how: `the ${f.days} you offered` },
      { label: 'Moves in the set', value: stiff ? '5' : '4', how: stiff ? 'hips, upper back, ankles, hamstrings, chest' : 'squat, push, hinge, carry' },
      hrFigure(f),
    ),
    moves: moves(
      { title: `${mins} minutes at ${at(f.start, ctx)}`, detail: stiff ? `Hip flexor stretch, cat and cow, calf raise and stretch, hamstring reach, doorway chest stretch. A minute or two each.` : `Sit to stand, wall push-up, glute bridge, carry something heavy. Two easy rounds.`, because: `You picked ${c.when}`, add: session(stiff ? 'Mobility' : 'Move', days, f, mins) },
      { title: 'Stand up every hour', detail: 'Two minutes. Shoulders, hips, a short walk.', add: { kind: 'habit', name: 'Stand and stretch at work', days: [1, 2, 3, 4, 5], area: 'body', slot: 4 } },
      c.steps,
      { title: 'A longer walk once a week', detail: 'Half an hour or more, no target pace, on one of your days.' },
      { title: 'Stretch to mild, never to pain', detail: 'Breathe out as you settle. Range comes over weeks.' },
      c.joints, c.bone, { title: 'Set the weekly number', detail: 'Short ones count in full.', add: workoutsTarget(Math.min(days.length, 7)) }, c.tiny,
    ),
  };
}

/** Heart, pregnancy or injury: gentle movement only, and clear it first. */
function gentleOptions(f: F, ctx: Ctx, c: ReturnType<typeof common>): Option[] {
  const preg = f.cond.includes('pregnant'), injury = f.cond.includes('injury');
  const clear: Move = { title: 'Get the all clear first', detail: `Ask ${preg ? 'your doctor or midwife' : injury ? 'a doctor or physiotherapist' : 'your doctor'} what is fine for you, and what should make you stop.`, because: preg ? 'You said you are pregnant or recently gave birth' : injury ? 'You said you have an injury' : 'You said heart or blood pressure', add: { kind: 'task', title: 'Ask a doctor about exercise', inDays: 3, pri: 1 } };
  /* Emergency signs (NHS heart attack and fainting pages, 2023). Pregnancy signs (NHS, 2023; ACOG CO 804, 2020). */
  const stop: Move = { title: 'Know when to stop', detail: `Chest pain or tightness, fainting or severe breathlessness: stop and call emergency services (999, 112 or your local number). ${preg ? 'Bleeding, fluid leaking, contractions, a bad headache, dizziness, calf swelling or the baby moving less: stop and ring your midwife or maternity unit straight away.' : 'Dizziness, a racing or uneven heartbeat or sharp pain: stop and get medical advice the same day.'}` };
  const make = (id: string, name: string, fits: string, sc: number, days: number[], mins: number, title: string, detail: string): Option => ({
    id, name, fits, score: sc,
    summary: `${title}, ${mins} minutes, ${dayNames(days)}. Comfortable throughout, able to talk in full sentences.`,
    figures: [
      { label: 'Time a session', value: `${mins} minutes`, how: mins < f.mins ? `starting small, below the ${f.mins} you offered` : `the ${f.mins} you offered, kept easy` },
      { label: 'Time a week', value: `${mins * days.length} minutes`, how: `${mins} × ${days.length}` },
      { label: 'How it should feel', value: 'Comfortable', how: 'you could chat the whole way through' },
    ],
    moves: moves(clear,
      { title: `${title} at ${at(f.start, ctx)}`, detail, because: `You picked ${c.when}`, add: session(title, days, f, mins) },
      stop,
      { title: 'Add a few minutes only if it felt fine', detail: 'Two or three more minutes after a week with no trouble the next day.' },
      { title: 'A tiny version', detail: 'A slow walk to the end of the road counts.', add: { kind: 'habit', name: 'A short gentle walk', tiny: 'Two minutes', area: 'body', slot: 1 } },
      f.sore.some((s) => s !== 'none') && c.joints,
      { title: 'Note how you feel afterward', detail: 'It helps the next conversation with your doctor.', add: { kind: 'task', title: 'Review how gentle exercise has felt', inDays: 14, pri: 2 } }),
  });
  const days = spread(Math.min(f.days, 5));
  return [
    make('gentle-walk', 'Gentle walking', 'The simplest safe start once you are cleared.', score(70, [[f.aim === 'move' || f.aim === 'stamina' || f.aim === 'fat', 10], [f.time === 'morning', 2], [injury && f.sore.includes('knees'), -25]]), days, Math.min(20, f.mins), 'Easy walk', `Flat ground, your own pace. Turn back while it still feels good.${preg ? ' Choose somewhere you are unlikely to fall.' : ''}`),
    make('gentle-mobility', 'Gentle mobility and breathing', 'For stiffness, or days when walking is too much.', score(58, [[f.aim === 'stiff', 24], [injury && f.sore.includes('knees'), 8], [preg, 6], [f.place !== 'out', 4]]), spread(Math.min(f.days, 4)), Math.min(20, f.mins), 'Gentle mobility', `Slow circles for neck, shoulders, hips and ankles, then five minutes of quiet breathing. No holding your breath.${preg ? ' Later in pregnancy, do not lie flat on your back.' : ''}`),
    make('gentle-chair', 'Seated movement', 'When standing for long is uncomfortable.', score(45, [[injury, 20], [f.sore.includes('knees'), 10], [f.age !== undefined && f.age >= 65, 12]]), spread(Math.min(f.days, 3)), 10, 'Seated exercises', 'Seated marching, ankle circles, shoulder rolls, gentle arm raises. Stay well within comfort.'),
  ];
}

function build(a: Answers, ctx: Ctx): PlanResult {
  const f = facts(a, ctx);
  const c = common(f, ctx);
  let options: Option[];
  if (f.gentle) options = gentleOptions(f, ctx, c);
  else {
    const main = mainPlan(f, ctx, c);
    const others = [minimum(f, ctx, c), homeOnly(f, ctx, c), sport(f, ctx, c), dailyShort(f, ctx, c)].filter((o) => o.id !== main.id);
    /* The plan built for their aim leads; the rest are ranked by how well they fit. */
    const best = Math.max(...others.map((o) => o.score));
    const third = others.map((o) => o.score).sort((x, y) => y - x)[1];
    const unwanted = !!f.race && f.hate.includes('running');
    /* Asked for a run but would rather not run: it sits below the leader. Listing it last settles ties. */
    main.score = unwanted ? Math.min(best, third + 1) : Math.max(main.score, Math.min(100, (f.days <= 1 ? third : best) + 1));
    options = unwanted ? [...others, main] : [main, ...others];
  }
  return rank(options, keep<string>(
    f.cond.includes('heart') && 'With a heart condition or high blood pressure, see your doctor before starting. No effort targets are set here.',
    f.cond.includes('pregnant') && 'In pregnancy or after birth, follow your doctor or midwife. This plan sets no effort targets.',
    f.cond.includes('injury') && 'Get the injury looked at. A physiotherapist can tell you what to load and what to rest.',
    f.age !== undefined && f.age < 18 && 'Under 18, aim to be active for about 60 minutes a day, and learn good form with a coach or adult before lifting anything demanding.',
    f.age !== undefined && f.age >= 65 && 'From 65, speak to a doctor first if you have not been active for some time, have a long-term condition or have had a fall.',
    f.age === undefined && 'Without your age, this uses adult figures. Under 18s need about 60 minutes of activity a day.',
    f.race && !f.gentle && !raceReady(f) && `These answers do not safely fit a ${f.race.name} in ${f.weeks} weeks. A later date is safer than a faster build.`,
    f.race && !f.gentle && raceReady(f) && `This assumes you can already run or run and walk for about ${roundTo(f.race.longNow * (f.exp === 'new' ? 0.9 : f.exp === 'some' ? 1 : 1.3), 5)} minutes comfortably. If not, start shorter and pick a later date.`,
    f.bmi !== undefined && f.bmi >= 30 && !f.gentle && 'Favouring low-impact work at first is kinder to joints.',
    'Chest pain or tightness, fainting during exercise or trouble breathing: stop and call emergency services (999, 112 or your local number). Do not drive yourself. This is general guidance, not medical advice.',
  ));
}

export const fitness = define({ domain: 'fitness', name: 'Fitness', promise: 'A training week that fits your days, kit and joints.', minutes: 4, slot: 1, questions, build });

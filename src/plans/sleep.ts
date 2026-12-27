import { duration } from '@/lib/date';
import { define, one, many, numQ, timeQ, opts, clamp, mod, d1, at, moves, keep, rank, score, EVERY_DAY } from './shared';
import { list, num, str, type Answers, type Ctx, type Option, type PlanResult, type Question } from './types';

const questions: Question[] = [
  timeQ('wakeWork', 'What time do you need to be up on work days?'),
  timeQ('wakeFree', 'And when do you wake on free days, without an alarm?'),
  timeQ('bed', 'When do you usually get into bed on work nights?'),
  timeQ('bedFree', 'And on nights before a free day?'),
  numQ('latency', 'How long does it take you to fall asleep?', 0, 180, { unit: 'minutes', step: 5 }),
  numQ('wakes', 'How many times do you wake in the night?', 0, 10, { unit: 'times' }),
  one('trouble', 'What bothers you most?', opts(['falling', 'Falling asleep'], ['staying', 'Staying asleep'], ['early', 'Waking too early'], ['time', 'Not enough hours for sleep'], ['irregular', 'My timing is all over the place'])),
  numQ('cups', 'Cups of tea, coffee or cola in a day', 0, 12, { unit: 'cups' }),
  timeQ('lastCup', 'When is the last one?', { when: (a) => num(a, 'cups') > 0 }),
  one('screens', 'Phone or screen at night', opts(['bed', 'In bed, until I sleep'], ['late', 'Until just before bed'], ['off', 'Mostly put away an hour before'])),
  one('naps', 'Daytime naps', opts(['none', 'Rarely'], ['short', 'Short, under half an hour'], ['long', 'Long or late in the day'])),
  many('life', 'Does any of this apply?', opts(['shift', 'I work shifts or nights'], ['kids', 'Small children wake me'], ['none', 'Neither'])),
  one('snore', 'Do you snore loudly or stop breathing in sleep, and feel sleepy by day?', opts(['no', 'No, or not that I know'], ['yes', 'Yes'])),
  one('since', 'How long has sleep been like this?', opts(['weeks', 'A few weeks'], ['months', 'One to three months'], ['long', 'More than three months'])),
];

interface S {
  wake: number; wakeFree: number; bed: number; bedFree: number; latency: number; wakes: number; trouble: string;
  cups: number; lastCup?: number; screens: string; naps: string; shift: boolean; kids: boolean; snore: boolean; long: boolean;
  need: number; inBed: number; asleep: number; target: number; shiftBy: number; jetlag: number; cutoff: number;
}

/** Shortest way round the clock from a to b, in minutes. Negative means earlier. */
export const gap = (from: number, to: number) => mod(to - from + 720) - 720;
export const midpoint = (bed: number, wake: number) => mod(bed + mod(wake - bed) / 2);
export const bedFor = (wake: number, needHours: number, latency: number) => mod(wake - needHours * 60 - latency);
/** Share of a dose left after some hours, with a five hour half-life. */
export const caffeineLeft = (hours: number) => Math.pow(0.5, hours / 5);

function read(a: Answers, ctx: Ctx): S {
  const wake = num(a, 'wakeWork', 420);
  const wakeFree = num(a, 'wakeFree', mod(wake + 60));
  const bed = num(a, 'bed', 1380);
  const bedFree = num(a, 'bedFree', bed);
  const latency = num(a, 'latency', 20);
  const wakes = num(a, 'wakes', 0);
  const trouble = str(a, 'trouble', 'time');
  const need = clamp(ctx.settings.targets.sleep || 8, 7, 9);
  const inBed = mod(wake - bed);
  /* Long fall-asleep times do not earn more time in bed: lying awake makes it worse. */
  const target = bedFor(wake, need, clamp(latency, 10, 30));
  return {
    wake, wakeFree, bed, bedFree, latency, wakes, trouble,
    cups: num(a, 'cups'), lastCup: num(a, 'cups') > 0 && typeof a.lastCup === 'number' ? a.lastCup : undefined,
    screens: str(a, 'screens', 'late'), naps: str(a, 'naps', 'none'),
    shift: list(a, 'life').includes('shift'), kids: list(a, 'life').includes('kids'),
    snore: str(a, 'snore') === 'yes', long: str(a, 'since') === 'long',
    need, inBed, asleep: Math.max(0, inBed - latency - wakes * 15), target,
    shiftBy: gap(bed, target),
    jetlag: Math.abs(gap(midpoint(bed, wake), midpoint(bedFree, wakeFree))),
    cutoff: mod(target - (trouble === 'falling' ? 10 : 8) * 60),
  };
}

const hm = (min: number) => duration(Math.round(min));

/** 15 to 20 minute steps every three days from the current bedtime to the target. */
export function shiftStages(bed: number, target: number, ctx: Ctx) {
  const total = gap(bed, target);
  if (Math.abs(total) < 15) return [];
  const n = Math.min(12, Math.ceil(Math.abs(total) / 20));
  return Array.from({ length: n }, (_, i) => ({
    when: `Days ${i * 3 + 1} to ${i * 3 + 3}`,
    what: `In bed by ${at(mod(Math.round((bed + (total * (i + 1)) / n) / 5) * 5), ctx)}.`,
  }));
}

function figures(s: S, ctx: Ctx) {
  const left = s.lastCup === undefined ? undefined : caffeineLeft(mod(s.target - s.lastCup) / 60);
  return keep<{ label: string; value: string; how: string }>(
    { label: s.shift ? 'Time asleep on work days' : 'Time asleep on work nights', value: hm(s.asleep), how: `${at(s.bed, ctx)} to ${at(s.wake, ctx)} is ${hm(s.inBed)} in bed, less ${s.latency} minutes to drop off and ${s.wakes} × 15 minutes awake` },
    { label: s.shift ? 'Into bed before a work day' : 'Bedtime to aim for', value: at(s.target, ctx), how: `${at(s.wake, ctx)} wake, less ${d1(s.need)} hours of sleep, less ${clamp(s.latency, 10, 30)} minutes to fall asleep` },
    { label: s.shift ? 'Free day time shift' : 'Weekend time shift', value: hm(s.jetlag), how: `middle of your sleep is ${at(midpoint(s.bed, s.wake), ctx)} for work and ${at(midpoint(s.bedFree, s.wakeFree), ctx)} on free days` },
    s.cups > 0 && { label: 'Last caffeine by', value: at(s.cutoff, ctx), how: `bedtime ${at(s.target, ctx)} less ${s.trouble === 'falling' ? 10 : 8} hours. Caffeine halves about every 5 hours` },
    left !== undefined && { label: 'Last cup still in you at bedtime', value: `${Math.round(left * 100)}%`, how: `0.5 to the power of (${d1(mod(s.target - s.lastCup!) / 60)} hours ÷ 5), from your ${at(s.lastCup!, ctx)} cup` },
  );
}

function commonMoves(s: S, ctx: Ctx) {
  const windStart = mod(s.target - 45);
  return {
    wind: { title: `Wind down from ${at(windStart, ctx)}`, detail: 'Lamps low, tomorrow written down, then something dull and pleasant on paper or in your ears.', because: s.screens === 'bed' ? 'You said the phone stays with you until you sleep' : s.trouble === 'falling' ? 'You said falling asleep is the hard part' : undefined, add: { kind: 'event' as const, title: 'Wind down', days: EVERY_DAY, start: windStart, mins: 45, cat: 'me' as const } },
    wake: { title: `Up at ${at(s.wake, ctx)}, seven days a week`, detail: s.jetlag > 60 ? `Keep free days within an hour of this. Right now your weekend runs ${hm(s.jetlag)} away from your week.` : 'Your week and weekend are already close. Keep it that way.', because: s.trouble === 'irregular' ? 'You said your timing is all over the place' : undefined, add: { kind: 'target' as const, key: 'wake' as const, value: s.wake, label: `Wake at ${at(s.wake, ctx)}` } },
    light: { title: 'Daylight soon after waking', detail: 'Ten minutes outside or by an open window. It sets the clock that makes you sleepy at night.', add: { kind: 'event' as const, title: 'Morning light', days: EVERY_DAY, start: mod(s.wake + 10), mins: 10, cat: 'health' as const } },
    bed: { title: `In bed by ${at(s.target, ctx)}`, detail: Math.abs(s.shiftBy) < 15 ? 'You are already there. Hold it.' : `That is ${Math.abs(s.shiftBy)} minutes ${s.shiftBy < 0 ? 'earlier' : 'later'} than now. Move in small steps, shown below.`, add: { kind: 'target' as const, key: 'bed' as const, value: s.target, label: `Bed by ${at(s.target, ctx)}` } },
    caffeine: s.cups > 0 && (s.lastCup === undefined || mod(s.lastCup - s.cutoff) < 720) && { title: `No caffeine after ${at(s.cutoff, ctx)}`, detail: s.cups > 4 ? `${s.cups} cups is a lot. Swap the afternoon ones first, then drop to four or fewer.` : 'Switch the late cup for water, warm milk or a caffeine-free tea.', because: s.lastCup !== undefined ? `You said your last cup is at ${at(s.lastCup, ctx)}` : undefined, add: { kind: 'habit' as const, name: `Last tea or coffee before ${at(s.cutoff, ctx)}`, area: 'body' as const, slot: 5 as const } },
    screen: s.screens !== 'off' && { title: 'Phone charges outside the bed', detail: 'Put it across the room or in the next one. A cheap alarm clock solves the alarm problem.', because: s.screens === 'bed' ? 'You said you use it in bed until you sleep' : 'You said screens run until bedtime', add: { kind: 'habit' as const, name: 'Phone away before bed', tiny: 'Phone out of arm’s reach', area: 'body' as const, slot: 6 as const } },
    nap: s.naps === 'long' && !s.shift && { title: 'Cap naps at 20 minutes, before 3pm', detail: 'Long or late naps spend the sleepiness you need tonight.', because: 'You said your naps run long or late' },
    awake: (s.wakes > 1 || s.latency > 30 || s.trouble === 'staying' || s.trouble === 'early') && { title: 'Awake for a while? Get up', detail: 'After about 20 minutes, sit somewhere dim with something quiet and go back when sleepy. Do not watch the clock.', because: s.latency > 30 ? `You said it takes ${s.latency} minutes to drop off` : s.wakes > 1 ? `You said you wake ${s.wakes} times a night` : 'You said staying asleep is the problem' },
    kids: s.kids && { title: 'Share the night where you can', detail: 'Agree who gets up on which nights, so each of you has some unbroken ones. Early nights count double on yours.', because: 'You said small children wake you' },
    shiftAnchor: s.shift && { title: 'Keep one anchor sleep block', detail: 'Choose 4 hours you can sleep on both shift and free days and protect it. Add a nap before a night shift. Dark glasses on the way home, curtains shut.', because: 'You said you work shifts' },
    log: { title: 'Note your sleep for two weeks', detail: 'Bed and wake time each morning, roughly. It shows whether this is working better than memory does.', add: { kind: 'task' as const, title: 'Look back at two weeks of sleep', inDays: 14, pri: 2 as const } },
    target: { title: `Aim for ${d1(s.need)} hours`, detail: 'This sets the number your sleep strip is measured against.', add: { kind: 'target' as const, key: 'sleep' as const, value: s.need, label: `${d1(s.need)} hours of sleep` } },
  };
}

function build(a: Answers, ctx: Ctx): PlanResult {
  const s = read(a, ctx);
  const m = commonMoves(s, ctx);
  const figs = figures(s, ctx);
  const irregular = s.trouble === 'irregular' || s.jetlag > 90;
  const broken = s.trouble === 'falling' || s.trouble === 'staying' || s.trouble === 'early';
  const short = s.asleep < s.need * 60 - 45;
  const stages = shiftStages(s.bed, s.target, ctx);

  const all: Option[] = keep<Option>(
    {
      id: 'wake', name: 'Fix the wake time first', fits: 'When nights and weekends drift and you want one rule to hold.',
      score: score(35, [[irregular, 35], [s.jetlag > 60, 10], [s.trouble === 'early', 5], [s.trouble === 'staying', 8], [s.shift, -30], [s.kids, -5]]),
      summary: `One fixed point: up at ${at(s.wake, ctx)} every day. Bedtime follows once you are sleepy on time.`,
      figures: figs, moves: moves(m.wake, m.light, m.bed, m.awake, m.caffeine, m.nap, m.screen, m.target, m.log), stages,
    },
    {
      id: 'wind', name: 'Build the wind-down first', fits: 'When you are tired but your head is still busy at bedtime.',
      score: score(35, [[s.trouble === 'falling', 35], [s.screens === 'bed', 18], [s.latency > 30, 12], [s.cups > 3, 4], [s.screens === 'off', -15], [s.trouble === 'time', -12]]),
      summary: `The last 45 minutes change before the clock does. Start at ${at(mod(s.target - 45), ctx)} and let sleep come.`,
      figures: figs, moves: moves(m.wind, m.screen, m.caffeine, m.awake, m.wake, m.kids, m.light, m.bed, m.log), stages,
    },
    {
      id: 'room', name: 'Give sleep more room', fits: 'When you sleep fine once down, there are just not enough hours.',
      score: score(30, [[s.shift, -30], [s.trouble === 'time', 38], [short, 20], [s.shiftBy < -30, 10], [broken && s.latency > 30, -25], [s.wakes > 2, -10], [!short, -15]]),
      summary: `Move bedtime toward ${at(s.target, ctx)} a little at a time and treat it like an appointment.`,
      figures: figs, moves: moves(m.bed, { title: 'Decide what gives', detail: 'Pick one evening thing to shorten or move to the weekend. An earlier bed has to come from somewhere.', because: s.trouble === 'time' ? 'You said there are not enough hours' : undefined, add: { kind: 'task', title: 'Choose one evening thing to cut back', inDays: 1, pri: 1 } }, m.wind, m.wake, m.caffeine, m.nap, m.kids, m.target, m.log), stages,
    },
    (s.shift || s.kids) && {
      id: 'patchwork', name: s.shift ? 'Protect a sleep block around shifts' : 'Sleep in the gaps you have', fits: s.shift ? 'For rotating or night work, where one fixed bedtime cannot happen.' : 'For the months when someone else decides when you wake.',
      score: score(40, [[s.shift, 45], [s.kids, 25], [s.kids && s.wakes > 1, 8]]),
      summary: s.shift ? 'No single bedtime. A protected core block, planned naps and careful light.' : 'Perfect nights are not on offer. Total sleep across the day is what you can move.',
      figures: figs, moves: moves(m.shiftAnchor, m.kids, { title: 'A 20 minute nap when it is offered', detail: 'Early afternoon, or before a night shift. Set an alarm.' }, m.wind, m.caffeine, m.screen, m.target, m.log),
    },
  );

  return rank(all, keep<string>(
    s.snore && 'Loud snoring or pauses in breathing with daytime sleepiness can be sleep apnoea. See a doctor about it, whatever else you change. Do not drive when sleepy.',
    s.long && broken && 'Trouble lasting more than three months is worth taking to a doctor or sleep specialist. Ask about CBT-I, the usual first treatment for long-running insomnia.',
    s.inBed < 330 && 'You have under five and a half hours in bed. That is too little to run on for long, so lengthening it comes first.',
    s.shift && 'Shift work strains sleep in ways a plan cannot fully fix. An occupational health doctor can help if it is affecting your safety.',
    s.asleep > 0 && !(s.snore || s.long) && 'If you feel unsafe to drive, or low for weeks, speak to a doctor.',
    'These are general habits, not medical advice. If you take sleep medicine, talk to whoever prescribed it before changing anything.',
  ));
}

export const sleep = define({ domain: 'sleep', name: 'Sleep', promise: 'A bedtime that fits your mornings, reached in small steps.', minutes: 3, slot: 6, questions, build });

import goals from '@/data/goals.json';
import { AREAS, type Area } from '@/store/schema';
import { define, one, many, numQ, opts, clamp, d1, at, cap, dayNames, spread, moves, keep, rank, plural, money } from './shared';
import { list, num, str, type Answers, type Ctx, type Option, type PlanResult, type Question } from './types';

interface Template { area: string; title: string; hours: number; steps: string[]; habit: string; suits: string[] }
const TEMPLATES = goals as Template[];

const areaOpts = opts(...AREAS.map((a) => [a.id, a.name] as [string, string]));
const involves = (area: string) => (a: Answers) => str(a, 'matters') === area || list(a, 'low').includes(area);
const questions: Question[] = [
  many('low', 'Which two parts of life feel lowest right now?', areaOpts),
  one('matters', 'Which one matters most this year?', areaOpts),
  numQ('hours', 'Hours a week you can honestly give it', 1, 20, { unit: 'hours' }),
  one('energy', 'Your energy these days', opts(['low', 'Low'], ['ok', 'Middling'], ['high', 'Good'])),
  one('spend', 'Money you can put toward it', opts(['none', 'Nothing'], ['little', 'A little'], ['some', 'Enough for classes or kit'])),
  one('last', 'What happened to your last goal?', opts(['forgot', 'I forgot about it'], ['big', 'It was too big'], ['life', 'Life got in the way'], ['bored', 'I got bored'], ['reached', 'I reached it'], ['none', 'I have not set one lately'])),
  one('drive', 'What keeps you going?', opts(['number', 'Watching a number move'], ['people', 'Doing it with people'], ['making', 'Making something'], ['calm', 'Feeling calmer'], ['seen', 'Being noticed for it'])),
  one('exp', 'With this area you are', opts(['starter', 'Just starting'], ['experienced', 'Not new to it'])),
  one('deadline', 'Deadlines', opts(['fixed', 'I like a firm date'], ['gentle', 'A rough month is enough'], ['open', 'No date, please'])),
  numQ('months', 'How many months from now?', 1, 12, { unit: 'months', when: (a) => str(a, 'deadline') === 'fixed' }),
  one('slot', 'When is there room?', opts(['morning', 'Mornings'], ['evening', 'Evenings'], ['weekend', 'Weekends'])),
  one('partner', 'Are you with a partner?', opts(['yes', 'Yes'], ['no', 'No']), { when: involves('love') }),
  one('kids', 'Children at home?', opts(['yes', 'Yes'], ['no', 'No']), { when: involves('family') }),
  one('working', 'Are you in work at the moment?', opts(['yes', 'Yes'], ['no', 'No, or between jobs']), { when: involves('work') }),
];

/** Drive is read from the wording of each template. */
const DRIVE: Record<string, RegExp> = {
  number: /\b(\d+|two|three|four|five|ten|twelve|percent)\b|save|budget|track|lose/i,
  people: /together|partner|family|child|host|club|team|parents|volunteer|night/i,
  making: /draw|write|bake|build|photo|song|cook|magic|portfolio|report/i,
  calm: /meditat|journal|gratitude|yoga|sleep|limit|walk|reduce|bedtime|water|stop/i,
  seen: /speak|talk|present|testimonial|portfolio|earn|meeting|team/i,
};

export interface Scored { t: Template; total: number; parts: [string, number][] }

/** The explicit scoring function: area, time, fit and drive, each shown to the person. */
export function scoreTemplate(t: Template, a: Answers): Scored {
  const matters = str(a, 'matters', 'body'), low = list(a, 'low');
  const free = num(a, 'hours', 3), energy = str(a, 'energy', 'ok'), last = str(a, 'last', 'none'), exp = str(a, 'exp', 'starter');
  const has = (s: string) => t.suits.includes(s);
  const area = (t.area === matters ? 40 : 0) + (low.includes(t.area) ? (t.area === matters ? 6 : 22) : 0);
  const time = t.hours <= free ? 20 - Math.min(10, (free - t.hours) * 1.2) : 20 - (t.hours - free) * 8;
  let suits = 0;
  if (exp === 'starter') suits += has('beginner') ? 7 : -3;
  else suits += has('ambitious') ? 8 : 0;
  if (energy === 'low') suits += (has('lowenergy') ? 10 : 0) - (t.hours >= 4 ? 10 : 0);
  if (energy === 'high') suits += has('ambitious') ? 6 : has('lowenergy') ? -3 : 0;
  if (str(a, 'spend') === 'none') suits += has('lowmoney') ? 7 : -7;
  if (str(a, 'spend') === 'some') suits += /swim|cafes|badminton|course|bake|ukulele|cycle|5k|5 km/i.test(t.title) ? 5 : 0;
  if (free <= 3) suits += has('busy') ? 5 : 0;
  if (last !== 'none' && last !== 'reached') suits += has('restart') ? 5 : 0;
  const d = str(a, 'drive', 'calm');
  const drive = DRIVE[d]?.test(`${t.title} ${d === 'making' || d === 'people' ? t.habit : ''}`) ? 14 : 0;
  const parts: [string, number][] = [['area', area], ['time', Math.round(time)], ['fit', suits], ['drive', drive]];
  return { t, parts, total: area + Math.round(time) + suits + drive };
}

/** Drop goals that need a partner, a child, a job or a card the person has not told us about. */
function allowed(t: Template, a: Answers) {
  const text = `${t.title} ${t.steps.join(' ')}`;
  /* Without a partner, only the goals that work with friends or family are left. */
  if (t.area === 'love' && str(a, 'partner') !== 'yes' && !/host|disagreement/i.test(t.title)) return false;
  if (/child/i.test(t.title) && str(a, 'kids') !== 'yes') return false;
  if (t.area === 'work') {
    const back = /return to work/i.test(t.title);
    const open = back || /portfolio|spreadsheet/i.test(t.title);
    if (str(a, 'working') === 'no' ? !open : back) return false;
  }
  if (/credit card|overdue/i.test(text) && !(involves('money')(a) && str(a, 'last') !== 'reached')) return false;
  return true;
}

const localise = (s: string, ctx: Ctx) =>
  ctx.settings.currency === 'INR' ? s : s.replace('a ten thousand rupee emergency fund', 'a small emergency fund').replace('five thousand rupees', money(100, ctx)).replace(/chai/g, 'tea');

/** Top three, without near-duplicates, with at least one from another part of life when a good one exists. */
export function pickThree(all: Scored[]): Scored[] {
  const sorted = [...all].sort((x, y) => y.total - x.total);
  const key = (s: Scored) => s.t.title.toLowerCase().replace(/5 km.*|5k.*/, 'run5').replace(/.*(books|online course|excel|spreadsheet|10 percent|swim).*/, '$1');
  const out: Scored[] = [sorted[0]];
  const fresh = (s: Scored) => !out.some((o) => key(o) === key(s));
  const other = sorted.find((s) => fresh(s) && s.t.area !== out[0].t.area && s.total >= sorted[0].total - 40);
  if (other) out.push(other);
  for (const s of sorted) {
    if (out.length === 3) break;
    if (fresh(s)) out.push(s);
  }
  return out.sort((x, y) => y.total - x.total);
}

function option(s: Scored, index: number, first: Scored, a: Answers, ctx: Ctx): Option {
  const t = s.t;
  const free = num(a, 'hours', 3), last = str(a, 'last', 'none'), drive = str(a, 'drive', 'calm'), slot = str(a, 'slot', 'evening');
  const title = localise(t.title, ctx), habit = localise(t.habit, ctx), steps = t.steps.map((x) => localise(x, ctx));
  const area = t.area as Area;
  const areaName = AREAS.find((x) => x.id === area)!.name.toLowerCase();
  const shrink = last === 'big';
  const wanted = shrink ? t.hours * 0.6 : t.hours;
  const hours = Math.round(Math.min(wanted, free) * 10) / 10;
  const smaller = shrink || t.hours > free;
  const months = str(a, 'deadline') === 'fixed' ? num(a, 'months', 3) : str(a, 'deadline') === 'gentle' ? (t.hours >= 4 ? 4 : 3) : undefined;
  const sessions = clamp(Math.round(hours), 1, slot === 'weekend' ? 2 : 4);
  const days = slot === 'weekend' ? [6, 0].slice(0, sessions) : spread(sessions);
  const mins = clamp(Math.round((hours * 60) / days.length / 5) * 5, 10, 180);
  const start = slot === 'morning' ? 420 : slot === 'weekend' ? 600 : 1140;
  /* A built-in time span would argue with the date the person picks. */
  const span = months !== undefined ? title.replace(/ (in|for) (\d+|two|three|six|eight|ten) (days|weeks|months)$/i, '') : title;
  const goalTitle = smaller ? `${span} (smaller first round)` : span;
  const goalSteps = keep<string>(
    smaller && 'Write down what 60 percent of this looks like and aim there first',
    ...steps,
    drive === 'people' && 'Ask one person to join you or check in',
    last === 'reached' && 'At halfway, decide what the stretch version would be',
  );
  const points = s.parts.map(([n, v]) => `${n} ${v}`).join(', ');

  const fits = index === 0
    ? `The closest match for ${areaName}, your time and what keeps you going.`
    : t.hours < first.t.hours
      ? `The lighter route: about ${d1(Math.min(t.hours, free))} ${Math.min(t.hours, free) === 1 ? 'hour' : 'hours'} a week.`
      : t.area !== first.t.area
        ? `If ${areaName} is what is really nagging at you.`
        : 'A different way into the same part of life.';

  return {
    id: title, name: span, fits, score: clamp(Math.round(20 + s.total * 0.8), 0, 100),
    summary: `${cap(areaName)}, about ${plural(hours, 'hour')} a week${months ? `, over ${plural(months, 'month')}` : ', with no end date'}.${smaller ? (shrink ? ' Cut to 60 percent because the last one was too big.' : ' Trimmed to the time you have.') : ''}`,
    figures: keep(
      { label: 'Hours a week', value: d1(hours), how: shrink ? `${d1(t.hours)} × 60% = ${d1(wanted)}, within the ${d1(free)} you have` : t.hours > free ? `it asks for ${d1(t.hours)}, you have ${d1(free)}` : `it asks for ${d1(t.hours)}, and you have ${d1(free)}` },
      { label: 'Each session', value: `${mins} minutes`, how: `${d1(hours)} × 60 ÷ ${days.length}${mins === 10 || mins === 180 ? ', kept between 10 and 180' : ', to the nearest 5'}` },
      { label: 'Match', value: `${clamp(Math.round(20 + s.total * 0.8), 0, 100)} out of 100`, how: `${points}. Then 20 + ${s.total} × 0.8${20 + s.total * 0.8 > 100 ? ', capped at 100' : ''}` },
      months !== undefined && { label: 'One step about every', value: plural(Math.max(1, Math.round((months * 4.33) / goalSteps.length)), 'week'), how: `${months} × 4.33 weeks ÷ ${goalSteps.length} steps` },
      months !== undefined && { label: 'Hours in total', value: d1(Math.round(hours * months * 4.33)), how: `${d1(hours)} × ${months} × 4.33 weeks` },
      { label: 'Left for everything else', value: plural(Math.round((free - hours) * 10) / 10, 'hour'), how: `${d1(free)} − ${d1(hours)}` },
    ),
    moves: moves(
      { title: 'Put the goal in the planner', detail: `${goalSteps.length} steps, in order.${months ? ` Check the date in ${plural(months, 'month')}.` : ''}`, add: { kind: 'goal', title: goalTitle, area, why: `${cap(areaName)} is ${str(a, 'matters') === area ? 'what matters most this year' : list(a, 'low').includes(area) ? 'one of the low spots right now' : 'worth some attention'}`, steps: goalSteps, metric: { unit: 'steps done', from: 0, to: goalSteps.length } } },
      { title: `This week: ${steps[0]}`, detail: 'Only this. The rest can wait until it is done.', add: { kind: 'task', title: steps[0], inDays: 4, pri: 1 } },
      { title: `Tiny habit: ${habit}`, detail: 'Small enough to do on a poor day.', because: str(a, 'energy') === 'low' ? 'You said energy is low' : undefined, add: { kind: 'habit', name: habit, area } },
      // Goals that are done in passing (water, steps, phone habits) need a habit, not an appointment.
      (t.hours <= 1 || /\b(daily|every day|each day|every night)\b/i.test(t.title)) && { title: 'Hang it on something you already do', detail: 'Straight after tea, lunch or brushing your teeth. It needs a cue, not a slot in the calendar.' },
      t.hours > 1 && !/\b(daily|every day|each day|every night)\b/i.test(t.title) && { title: `${dayNames(days)} at ${at(start, ctx)}`, detail: `${mins} minutes set aside. Move it if it clashes, do not delete it.`, because: slot === 'weekend' ? 'You said weekends have room' : `You said ${slot}s have room`, add: { kind: 'event', title: span, days, start, mins, cat: area === 'work' ? 'work' : area === 'body' ? 'health' : area === 'family' || area === 'love' ? 'family' : 'me' } },
      last === 'forgot' && { title: 'A check-in every Sunday', detail: 'Ten minutes: what moved, what is next.', because: 'You said you forgot about the last one', add: { kind: 'event', title: 'Goal check-in', days: [0], start: 1080, mins: 10, cat: 'me' } },
      last === 'big' && { title: 'Hold it small for a month', detail: 'Raise it only after four weeks that felt manageable.', because: 'You said the last one was too big' },
      last === 'life' && { title: 'Decide the bad-week version now', detail: `On a full week, do only the tiny habit. That counts as staying with it.`, because: 'You said life got in the way' },
      last === 'bored' && { title: 'Change one thing in week four', detail: 'A new place, partner, book or route. Plan the change now, before boredom picks for you.', because: 'You said you got bored', add: { kind: 'task', title: 'Freshen up the goal with one change', inDays: 28, pri: 2 } },
      last === 'reached' && { title: 'Set the stretch in advance', detail: 'You finish things. Name what comes after, so the end is not a drop.', because: 'You said you reached the last one' },
      drive === 'people' && { title: 'Ask someone in', detail: 'A friend who does it with you, or one who gets a message each week.', because: 'You said people keep you going', add: { kind: 'task', title: 'Ask one person to join or check in', inDays: 3, pri: 1 } },
      drive === 'number' && { title: 'Keep the count where you see it', detail: `Steps done out of ${goalSteps.length}, on the goal itself.`, because: 'You said a moving number helps' },
      drive === 'seen' && { title: 'Tell someone when a step is done', detail: 'A short message with proof. It makes the work visible.', because: 'You said being noticed matters' },
      drive === 'making' && { title: 'Keep what you make', detail: 'A folder, a shelf or an album. Seeing the pile grow is the reward.', because: 'You said making things keeps you going' },
      drive === 'calm' && { title: 'Notice how you feel after', detail: 'One word in your journal. Keep the parts that leave you calmer.', because: 'You said calm is what you are after' },
      str(a, 'spend') === 'none' && { title: 'Spend nothing', detail: 'Use a library, a free video, a park or a borrowed thing. Skip any step that asks you to buy.', because: 'You said there is no money for this' },
    ),
    stages: [
      { when: 'Week 1', what: steps[0] + '.' },
      { when: 'Weeks 2 to 4', what: `${steps[1]}.` },
      { when: months ? `Up to month ${months}` : 'After that', what: `${steps.slice(2).join('. ')}.` },
    ],
  };
}

function build(a: Answers, ctx: Ctx): PlanResult {
  const scored = TEMPLATES.filter((t) => allowed(t, a)).map((t) => scoreTemplate(t, a));
  const three = pickThree(scored);
  const low = list(a, 'low');
  return rank(three.map((s, i) => option(s, i, three[0], a, ctx)), keep<string>(
    low.length > 2 && 'You marked more than two low spots. Pick one to work on and let the others wait.',
    str(a, 'energy') === 'low' && 'If energy has been low for weeks, or things feel heavy, a doctor is a good first step.',
    `A goal for ${ctx.year} is a guess about the year. Change it when you learn something, that is not failing.`,
  ));
}

export const goal = define({ domain: 'goal', name: 'What should my goal be?', promise: 'Three goals that fit your time, energy and what matters.', minutes: 3, slot: 8, questions, build });

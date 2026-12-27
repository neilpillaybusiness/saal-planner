import { define, one, many, numQ, opts, clamp, d1, at, cap, join, moves, keep, rank, score, plural, dayNames } from './shared';
import { list, num, str, type Add, type Answers, type Ctx, type Figure, type Move, type Option, type PlanResult, type Question } from './types';

const started = (a: Answers) => str(a, 'stage') !== 'starting';
const questions: Question[] = [
  one('aim', 'What should your posting do?', opts(['reach', 'Get me known'], ['trust', 'Build trust'], ['sell', 'Sell something'])),
  one('who', 'Who is it for?', opts(['local', 'People near me'], ['business', 'Businesses and professionals'], ['peers', 'People in my field'], ['public', 'A wider public with a shared interest'])),
  many('platforms', 'Which platforms can you see yourself on?', opts(['instagram', 'Instagram'], ['linkedin', 'LinkedIn'], ['youtube', 'YouTube'], ['whatsapp', 'WhatsApp'], ['x', 'X'], ['blog', 'A blog'], ['newsletter', 'Email newsletter'])),
  numQ('hours', 'Hours a week for making and replying', 1, 40, { unit: 'hours' }),
  one('camera', 'Being on camera', opts(['face', 'Happy to'], ['voice', 'Voice only'], ['no', 'No thank you'])),
  many('strengths', 'What comes easily?', opts(['talk', 'Talking'], ['write', 'Writing'], ['show', 'Showing my work'], ['teach', 'Explaining things'])),
  one('stage', 'Where are you now?', opts(['starting', 'Not started'], ['stuck', 'Started and stalled'], ['steady', 'Posting regularly'])),
  numQ('posts', 'Posts in a normal week now', 0, 50, { unit: 'posts', when: started }),
  one('fail', 'What got in the way before?', opts(['time', 'No time'], ['ideas', 'No ideas'], ['views', 'Nobody saw it'], ['nerves', 'Nerves'], ['perfect', 'Fiddling until it never went out'], ['none', 'Nothing yet']), { when: started }),
  one('offer', 'Do you have something to sell?', opts(['yes', 'Yes'], ['no', 'Not yet'])),
  one('day', 'Which day could you make things in one go?', opts(['6', 'Saturday'], ['0', 'Sunday'], ['1', 'Monday'], ['3', 'Wednesday'], ['5', 'Friday'])),
  one('time', 'What part of that day?', opts(['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening'])),
];

const NAMES: Record<string, string> = { instagram: 'Instagram', linkedin: 'LinkedIn', youtube: 'YouTube', whatsapp: 'WhatsApp', x: 'X', blog: 'Blog', newsletter: 'Newsletter' };
/** Minutes to make one piece, start to finish. This is the table the post count comes from. */
export const COST = { text: 30, photo: 45, carousel: 90, video: 120, voice: 100, long: 300, letter: 180 } as const;
type Format = keyof typeof COST;
const FORMAT_NAME: Record<Format, string> = { text: 'text post', photo: 'photo and caption', carousel: 'slide post', video: 'short video', voice: 'voice-over video', long: 'long video', letter: 'newsletter or article' };

function formatFor(platform: string, camera: string, strengths: string[]): Format {
  const s = (x: string) => strengths.includes(x);
  if (platform === 'newsletter' || platform === 'blog') return 'letter';
  if (platform === 'youtube') return camera === 'no' ? 'voice' : s('teach') ? 'long' : camera === 'face' ? 'video' : 'voice';
  if (platform === 'instagram') return camera === 'face' && s('talk') ? 'video' : s('show') ? 'photo' : camera === 'voice' && s('talk') ? 'voice' : 'carousel';
  if (platform === 'linkedin') return s('teach') && !s('write') ? 'carousel' : 'text';
  if (platform === 'whatsapp') return s('show') ? 'photo' : 'text';
  return 'text';
}

/** Posts a week that the hours really allow, keeping a fifth for replying. */
export const postsFor = (hours: number, cost: number) => clamp(Math.floor((hours * 60 * 0.8) / cost), 0, 7);

/** The 5/3/2 idea: useful, personal, offer. Bent by the aim. Out of ten. */
export const MIX: Record<string, [number, number, number]> = { reach: [6, 3, 1], trust: [5, 4, 1], sell: [4, 3, 3] };

const PILLARS: Record<string, (who: string) => string> = {
  talk: (w) => `Your take on a question ${w} keep asking`,
  write: (w) => `A short lesson ${w} can use today`,
  show: () => 'Work in progress, before and after',
  teach: (w) => `One how-to that saves ${w} time or money`,
};
const WHO: Record<string, string> = { local: 'people nearby', business: 'business owners', peers: 'people in your field', public: 'curious people' };

function facts(a: Answers) {
  const aim = str(a, 'aim', 'trust'), camera = str(a, 'camera', 'no');
  const strengths = list(a, 'strengths').length ? list(a, 'strengths') : ['show'];
  const platforms = list(a, 'platforms');
  const who = str(a, 'who', 'public');
  const usable = platforms.length ? platforms : [who === 'business' ? 'linkedin' : who === 'local' ? 'whatsapp' : 'instagram'];
  const order: Record<string, string[]> = { local: ['instagram', 'whatsapp', 'youtube'], business: ['linkedin', 'newsletter', 'youtube'], peers: ['linkedin', 'x', 'blog'], public: ['instagram', 'youtube', 'x'] };
  const main = order[who].find((p) => usable.includes(p)) ?? usable[0];
  return {
    aim, camera, strengths, usable, main, who, whoWord: WHO[who],
    hours: num(a, 'hours', 3), stage: str(a, 'stage', 'starting'), fail: str(a, 'fail', 'none'),
    now: typeof a.posts === 'number' ? a.posts : undefined,
    sells: str(a, 'offer') === 'yes',
    day: Number(str(a, 'day', '0')),
    start: str(a, 'time') === 'afternoon' ? 840 : str(a, 'time') === 'evening' ? 1110 : 600,
  };
}
type F = ReturnType<typeof facts>;

interface Shape { id: string; name: string; fits: string; platform: string; format: Format; summary: (n: string) => string; extra: Move[]; score: number }

function cadence(f: F, format: Format) {
  const fit = postsFor(f.hours, COST[format]);
  let n = Math.max(1, fit);
  let why = '';
  if (f.stage === 'starting' && n > 3) { n = 3; why = 'held at 3 while you start'; }
  if (f.fail === 'time' && n > 2) { n = 2; why = 'held at 2 because time ran out before'; }
  if (f.fail === 'perfect' && n > 3) { n = 3; why = 'held at 3 so finishing beats polishing'; }
  if (f.now !== undefined && f.now > 0 && n > f.now + 2) { n = f.now + 2; why = `no more than 2 above your ${f.now} now`; }
  const fortnightly = fit === 0;
  return { n, why, fortnightly };
}

function option(f: F, ctx: Ctx, sh: Shape): Option {
  const { n, why, fortnightly } = cadence(f, sh.format);
  const cost = COST[sh.format];
  const channel = NAMES[sh.platform];
  const [useful, story, ask] = MIX[f.aim];
  const month = fortnightly ? 2 : n * 4;
  const per = (x: number) => Math.round((month * x) / 10);
  const askName = f.sells ? 'offer' : 'invitation to reply';
  const pillars = keep<string>(...f.strengths.slice(0, 3).map((s) => PILLARS[s]?.(f.whoWord)), f.sells ? 'What you sell, and who it helped' : 'What you are learning as you go', 'The person behind it: why you do this');
  const rate = fortnightly ? 'One every two weeks' : `${n} a week`;
  const gapDays = fortnightly ? 14 : 7 / n;
  const ideas: [string, 'reach' | 'trust' | 'sell'][] = [
    [f.strengths.includes('show') ? 'Show one job from start to finish' : `Answer the question ${f.whoWord} ask most`, 'reach'],
    ['Why you started, told in one moment', 'trust'],
    [f.strengths.includes('teach') ? 'How to do one small thing properly' : `A mistake ${f.whoWord} often make, and the fix`, 'reach'],
    [f.sells ? 'What you sell, who it is for, the price' : 'Ask what they are stuck on', f.sells ? 'sell' : 'trust'],
    [f.strengths.includes('talk') ? 'An opinion you hold that others in your field skip' : 'Before and after, with what changed', 'trust'],
    [f.sells ? 'A customer’s words, with permission' : 'What you learned from the first five posts', f.sells ? 'sell' : 'reach'],
  ];
  const items: Move[] = ideas.map(([title, goal], i) => {
    const inDays = Math.round(3 + i * gapDays);
    return { title: `Post ${i + 1}: ${title}`, detail: `${cap(FORMAT_NAME[sh.format])} on ${channel}, in about ${plural(inDays, 'day')}.`, add: { kind: 'content', title, channel, goal, inDays } as Add };
  });
  const batchMins = fortnightly ? 45 : clamp(Math.round((Math.max(n, 1) * cost) / 15) * 15, 30, 240);
  const batch: Move = { title: `Make it all on ${dayNames([f.day]) === 'every day' ? 'one day' : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][f.day]}`, detail: `${d1(batchMins / 60)} hours from ${at(f.start, ctx)}: ${fortnightly ? 'one week draft, the next week finish and post' : 'pick topics, make, schedule'}.`, because: f.fail === 'time' ? 'You said time was the problem' : undefined, add: { kind: 'event', title: 'Content batch', days: [f.day], start: f.start, mins: batchMins, cat: 'work' } };
  const reply: Move = { title: 'Reply for ten minutes on posting days', detail: 'Answer comments and messages, and leave two useful comments on other people’s posts.', add: { kind: 'habit', name: 'Reply and comment', per: clamp(n, 1, 7), area: 'work', slot: 4 } };
  const bank: Move = { title: 'Keep an idea list', detail: `Every question ${f.whoWord} ask you goes on it. Aim for twenty before you need them.`, because: f.fail === 'ideas' ? 'You said you ran out of ideas' : undefined, add: { kind: 'task', title: 'Write down 20 post ideas', inDays: 2, pri: 1 } };
  const fix: Move | false =
    f.fail === 'views' ? { title: 'Rewrite the first line', detail: 'The opening line or first two seconds decide it. Write three and keep the plainest, most specific one.', because: 'You said nobody saw it' }
      : f.fail === 'nerves' ? { title: 'The first three can be private', detail: 'Make them, send them to one friend, then post. Nerves fade with count, not with waiting.', because: 'You said nerves stopped you' }
        : f.fail === 'perfect' ? { title: 'Set a timer per piece', detail: `${cost} minutes, then it goes out as it is.`, because: 'You said fiddling stopped you' }
          : false;
  const measure = f.stage === 'starting' ? { what: 'Posts published', detail: 'For the first month, only count what went out.' } : f.stage === 'stuck' ? { what: 'Saves, shares and replies', detail: 'They say more about usefulness than views do.' } : f.aim === 'sell' ? { what: 'Enquiries and sales from posts', detail: 'Ask every buyer where they found you.' } : f.aim === 'reach' ? { what: 'New followers or subscribers a week', detail: 'Note which posts they came from.' } : { what: 'Replies and messages', detail: 'Real conversations are the sign of trust.' };

  return {
    id: sh.id, name: sh.name, fits: sh.fits, score: sh.score,
    summary: sh.summary(`${rate.toLowerCase()} ${sh.platform === 'newsletter' ? 'by newsletter' : sh.platform === 'blog' ? 'on your blog' : `on ${channel}`}`),
    figures: keep<Figure>(
      { label: 'Posts', value: rate, how: fortnightly ? `one ${FORMAT_NAME[sh.format]} takes ${cost} minutes and you have ${d1(f.hours * 48)} a week for making` : `${d1(f.hours)} h × 60 × 80% ÷ ${cost} minutes = ${postsFor(f.hours, cost)}${why ? `, ${why}` : ''}` },
      { label: 'Making table', value: `${FORMAT_NAME[sh.format]}: ${cost} min`, how: `text ${COST.text}, photo ${COST.photo}, slides ${COST.carousel}, short video ${COST.video}, long video ${COST.long}, article ${COST.letter} minutes` },
      { label: 'Mix out of ten', value: `${useful} useful, ${story} personal, ${ask} ${f.sells ? 'offer' : 'ask'}`, how: `the 5/3/2 starting mix, bent because you want to ${f.aim === 'reach' ? 'get known' : f.aim === 'trust' ? 'build trust' : 'sell'}` },
      { label: 'In a month', value: `${month} posts`, how: month < 4 ? `too few to split by month, so keep the mix across three months` : `about ${per(useful)} useful, ${per(story)} personal and ${Math.max(0, month - per(useful) - per(story))} with an ${askName}` },
      { label: 'Measure', value: measure.what, how: measure.detail },
    ),
    moves: moves(
      sh.extra[0],
      batch,
      { title: `Pillars: ${pillars.length} things to rotate`, detail: pillars.join('. ') + '.', because: `You said ${join(f.strengths.map((s) => (s === 'talk' ? 'talking' : s === 'write' ? 'writing' : s === 'show' ? 'showing work' : 'explaining')))} comes easily` },
      fix, ...items.slice(0, 2), ...sh.extra.slice(1), bank, reply, ...items.slice(2),
    ).slice(0, 9),
    stages: [
      { when: 'Each piece, step 1', what: `Make the ${FORMAT_NAME[sh.format]} for ${channel}.` },
      { when: 'Step 2, same week', what: sh.format === 'video' || sh.format === 'voice' || sh.format === 'long' ? 'Cut its best line into a text post or status.' : sh.format === 'letter' ? 'Pull three short posts out of it.' : 'Reuse it as a story or status with one added line.' },
      { when: 'Step 3, a month on', what: 'Rework the piece that did best into a longer or fuller one.' },
      { when: 'Upcoming', what: items.map((x, i) => `${i + 1}. ${x.title.replace(/^Post \d: /, '')}`).join('; ') + '.' },
    ],
  };
}

function build(a: Answers, ctx: Ctx): PlanResult {
  const f = facts(a);
  const fmt = formatFor(f.main, f.camera, f.strengths);
  const writes = f.strengths.includes('write');
  const second = f.usable.find((p) => p !== f.main);
  const mainName = NAMES[f.main];
  const deepFmt: Format = f.main === 'youtube' ? (f.camera === 'no' ? 'voice' : 'video') : fmt === 'long' ? 'video' : fmt;
  const letterHome = f.usable.includes('blog') && !f.usable.includes('newsletter') ? 'blog' : 'newsletter';

  const shapes: Shape[] = keep<Shape>(
    {
      id: `deep-${f.main}`, name: `Go deep on ${mainName}`, fits: 'One place done well before adding another.', platform: f.main, format: deepFmt,
      score: score(54, [[f.stage !== 'steady', 14], [f.hours <= 4, 8], [f.fail === 'time', 8], [f.usable.length === 1, 10], [f.stage === 'steady' && f.usable.length > 2, -10]]),
      summary: (n) => `${cap(n)}, in one format you can repeat without thinking about it.`,
      extra: [{ title: `Make ${mainName} the only one for 60 days`, detail: 'Same format, same days. Leave the other platforms alone.' }],
    },
    second !== undefined && {
      id: 'ladder', name: 'One idea, several places', fits: 'You already post and want more from each piece.', platform: f.main, format: fmt,
      score: score(40, [[f.stage === 'steady', 30], [f.hours >= 6, 12], [f.usable.length >= 3, 8], [f.stage === 'starting', -12]]),
      summary: (n) => `${cap(n)}, then each piece reshaped for ${NAMES[second!]}.`,
      extra: [{ title: `Reshape for ${NAMES[second]}`, detail: 'Change the opening and the length, not the idea. Ten minutes each.', add: { kind: 'habit', name: `Repost on ${NAMES[second]}`, per: 1, area: 'work', slot: 6 } }],
    },
    {
      id: 'letter', name: letterHome === 'blog' ? 'Write it long first' : 'Newsletter first', fits: 'Writing comes easier than performing, and you want a list you own.', platform: letterHome, format: 'letter',
      score: score(28, [[writes, 22], [f.usable.includes('newsletter') || f.usable.includes('blog'), 26], [f.aim === 'trust', 12], [f.camera === 'no', 8], [f.hours >= 5, 8], [f.hours < 4, -18], [f.aim === 'reach', -12], [!writes, -8]]),
      summary: (n) => `${cap(n)}, with short posts cut from it to bring people in.`,
      extra: [{ title: 'Start a list with ten people', detail: 'Ask people who already know you. Send even if it is only ten.', add: { kind: 'task', title: 'Invite ten people to the list', inDays: 5, pri: 1 } }],
    },
    {
      id: 'borrow', name: 'Borrow an audience', fits: 'Few people follow you yet. Go where they already are.', platform: f.main, format: f.camera === 'face' ? 'video' : f.camera === 'voice' ? 'voice' : writes ? 'text' : 'photo',
      score: score(36, [[f.fail === 'views', 34], [f.aim === 'reach', 18], [f.stage === 'starting', 8], [f.strengths.includes('talk'), 8], [f.strengths.includes('teach'), 6], [f.fail === 'nerves', -15], [f.stage === 'steady', -6]]),
      summary: (n) => `A guest spot or joint post each fortnight, and your own posting at ${n}.`,
      extra: [{ title: 'Ask two people with your audience', detail: 'Offer a guest post, a short talk or a joint piece that helps their people. Make the ask specific.', because: f.fail === 'views' ? 'You said nobody saw your posts' : undefined, add: { kind: 'task', title: 'Pitch two guest or joint pieces', inDays: 7, pri: 1 } }],
    },
    {
      id: 'status', name: 'Small and private', fits: 'Sell or stay in touch with people who already have your number.', platform: 'whatsapp', format: f.strengths.includes('show') ? 'photo' : 'text',
      score: score(26, [[f.usable.includes('whatsapp'), 24], [f.who === 'local', 18], [f.aim === 'sell', 14], [f.fail === 'nerves', 18], [f.camera === 'no', 6], [f.aim === 'reach', -22]]),
      summary: (n) => `${cap(n)}: statuses and a short note to people who opted in.`,
      extra: [{ title: 'Make an opt-in list', detail: 'Ask before adding anyone. Use a broadcast list, not a busy group.', add: { kind: 'task', title: 'Ask contacts who wants updates', inDays: 3, pri: 1 } }],
    },
  );

  return rank(shapes.map((s) => option(f, ctx, s)), keep<string>(
    f.aim === 'sell' && !f.sells && 'You want to sell but have nothing to sell yet. Use these weeks to ask what people would pay for.',
    f.hours < 2 && 'At under two hours a week, growth will be slow. Steady still beats a burst that stops.',
    f.sells && 'Say when something is paid or sponsored, and get permission before quoting a customer.',
    'No plan can promise views. Do not buy followers, and step back if checking numbers starts to get to you.',
  ));
}

export const content = define({ domain: 'content', name: 'Content', promise: 'What to post, how often, and the first six ideas.', minutes: 3, slot: 7, questions, build });

import { define, one, many, numQ, opts, clamp, d1, big, at, cap, join, dayNames, moves, keep, rank, score, money, plural } from './shared';
import { list, num, str, type Answers, type Ctx, type Figure, type Move, type Option, type PlanResult, type Question } from './types';

const notIdea = (a: Answers) => str(a, 'stage') !== 'idea';
const questions: Question[] = [
  one('stage', 'Where is the business?', opts(['idea', 'Still an idea'], ['first', 'First few customers'], ['steady', 'Ticking over'], ['stuck', 'Stuck'], ['scaling', 'Growing and stretched'])),
  one('type', 'What kind is it?', opts(['service', 'A service'], ['product', 'A product'], ['shop', 'A local shop or food place'], ['creator', 'Creator or courses'], ['freelance', 'Freelancing'])),
  numQ('hours', 'Hours a week you can give it', 2, 90, { unit: 'hours' }),
  numQ('target', 'Monthly income you want from it', 0, 1e12, { optional: true }),
  numQ('price', 'What a typical sale or client is worth', 0, 1e12, { optional: true, help: 'For repeat work, the amount one customer pays in a month.' }),
  numQ('now', 'Sales or clients in a normal month now', 0, 100000, { optional: true, when: notIdea }),
  numQ('deliver', 'Hours of work to deliver one sale', 0, 500, { optional: true }),
  many('lead', 'Where have customers come from, or could they?', opts(['referrals', 'Word of mouth'], ['outreach', 'Contacting people'], ['content', 'Posting online'], ['walkin', 'Walking past'], ['market', 'Marketplaces and listings'], ['ads', 'Paid ads'], ['none', 'Nowhere yet'])),
  one('close', 'Of people seriously interested, how many buy?', opts(['unknown', 'I do not know'], ['10', 'About 1 in 10'], ['5', 'About 1 in 5'], ['3', 'About 1 in 3'], ['2', 'Half or more'])),
  one('block', 'What is the biggest block?', opts(['leads', 'Not enough people asking'], ['closing', 'They ask, then do not buy'], ['delivery', 'Getting the work done'], ['price', 'Not earning enough per sale'], ['time', 'No time'], ['focus', 'Too many things at once'])),
  many('hate', 'What would you avoid if you could?', opts(['cold', 'Contacting strangers'], ['posting', 'Posting online'], ['calls', 'Phone and video calls'], ['none', 'Nothing much'])),
  many('days', 'Which days can you work on it?', opts(['1', 'Mon'], ['2', 'Tue'], ['3', 'Wed'], ['4', 'Thu'], ['5', 'Fri'], ['6', 'Sat'], ['0', 'Sun'])),
  one('time', 'And what part of the day?', opts(['morning', 'Morning'], ['afternoon', 'Afternoon'], ['evening', 'Evening'])),
];

const WORDS: Record<string, { sale: string; talk: string; talks: string; reach: string }> = {
  service: { sale: 'client', talk: 'conversation', talks: 'conversations', reach: 'people to contact' },
  freelance: { sale: 'project', talk: 'conversation', talks: 'conversations', reach: 'people to contact' },
  product: { sale: 'order', talk: 'product page visit', talks: 'product page visits', reach: 'people to reach' },
  shop: { sale: 'sale', talk: 'visit', talks: 'visits', reach: 'people to reach' },
  creator: { sale: 'buyer', talk: 'look at the offer', talks: 'looks at the offer', reach: 'people to reach' },
};

/** Target back to weekly actions. Every division rounds up: you cannot sell half a thing. */
export function funnel(target: number, price: number, closeRate: number, replyRate: number) {
  const sales = Math.ceil(target / price);
  const talks = Math.ceil(sales / closeRate - 1e-9);
  const reach = Math.ceil(talks / replyRate - 1e-9);
  return { sales, talks, reach, reachWeek: Math.ceil(reach / 4.33) };
}

/** A shop owner's day is already spent serving, so only a slice goes on winning custom. */
const selling = (type: string, hours: number) => (type === 'shop' ? clamp(hours * 0.1, 1, 8) : clamp(hours * 0.35, 1, 20));

function facts(a: Answers) {
  const type = str(a, 'type', 'service');
  const lead = list(a, 'lead'), hate = list(a, 'hate');
  const closeKey = str(a, 'close', 'unknown');
  const closeRate = closeKey === 'unknown' ? (type === 'shop' ? 0.5 : 0.2) : 1 / Number(closeKey);
  const replyRate = lead.includes('referrals') ? 0.3 : type === 'product' || type === 'creator' ? 0.05 : type === 'shop' ? 0.1 : 0.15;
  const target = num(a, 'target') || undefined, price = num(a, 'price') || undefined;
  const fn = target && price ? funnel(target, price, closeRate, replyRate) : undefined;
  const hours = num(a, 'hours', 10);
  const deliver = typeof a.deliver === 'number' ? a.deliver : undefined;
  const deliverWeek = fn && deliver !== undefined ? (fn.sales * deliver) / 4.33 : undefined;
  const sellWeek = fn ? (type === 'service' || type === 'freelance' ? fn.reachWeek * 0.2 + fn.talks / 4.33 : selling(type, hours)) : undefined;
  const picked = list(a, 'days').map(Number);
  const time = str(a, 'time', 'morning');
  return {
    type, lead, hate, closeKey, closeRate, replyRate, target, price, fn, hours, deliver, deliverWeek, sellWeek,
    over: fn && deliverWeek !== undefined && deliverWeek + sellWeek! > hours,
    stage: str(a, 'stage', 'first'), block: str(a, 'block', 'leads'),
    now: typeof a.now === 'number' ? a.now : undefined,
    days: picked.length ? picked : [2, 4],
    start: time === 'morning' ? 540 : time === 'afternoon' ? 840 : 1140,
    w: WORDS[type] ?? WORDS.service,
  };
}
type F = ReturnType<typeof facts>;

function figures(f: F, ctx: Ctx): Figure[] {
  const m = (n: number) => money(n, ctx);
  const assumed = f.closeKey === 'unknown' ? ', assumed until you have counted' : '';
  const out: Figure[] = [];
  if (f.fn) {
    out.push({ label: `${cap(f.w.sale)}s needed a month`, value: big(f.fn.sales), how: `${m(f.target!)} ÷ ${m(f.price!)}, rounded up` });
    out.push({ label: `${cap(f.w.talks)} needed a month`, value: big(f.fn.talks), how: `${f.fn.sales} ÷ ${Math.round(f.closeRate * 100)}% who buy${assumed}` });
    out.push({ label: `${cap(f.w.reach)} a week`, value: big(f.fn.reachWeek), how: `${f.fn.talks} ÷ ${Math.round(f.replyRate * 100)}% who respond ÷ 4.33 weeks. The response rate is a starting guess` });
    if (f.deliverWeek !== undefined) out.push({ label: 'Hours it takes a week', value: `${d1(f.deliverWeek + f.sellWeek!)} of ${d1(f.hours)}`, how: `delivery ${f.fn.sales} × ${d1(f.deliver!)} h ÷ 4.33 = ${d1(f.deliverWeek)}, plus about ${d1(f.sellWeek!)} selling${f.type === 'service' || f.type === 'freelance' ? ' (12 minutes a contact, an hour a conversation)' : ''}` });
    const up = Math.round(f.price! * 1.2);
    out.push({ label: 'With a 20% higher price', value: `${big(Math.ceil(f.target! / up))} ${f.w.sale}s`, how: `${m(f.target!)} ÷ ${m(up)}, down from ${f.fn.sales}` });
    if (f.now !== undefined) out.push({ label: 'Gap to close', value: `${big(Math.max(0, f.fn.sales - f.now))} more a month`, how: `${f.fn.sales} needed less ${big(f.now)} now` });
  } else {
    out.push({ label: `${cap(f.w.talks)} per ${f.w.sale}`, value: `about ${Math.round(1 / f.closeRate)}`, how: `1 ÷ ${Math.round(f.closeRate * 100)}% who buy${assumed}` });
    out.push({ label: 'Time to win custom each week', value: `${d1(selling(f.type, f.hours))} hours`, how: `about ${f.type === 'shop' ? 'a tenth' : 'a third'} of your ${d1(f.hours)} hours` });
    out.push(f.price
      ? { label: `Ten ${f.w.sale}s would bring`, value: m(f.price * 10), how: `10 × ${m(f.price)}` }
      : f.target
        ? { label: 'At ten sales a month, charge', value: m(Math.ceil(f.target / 10)), how: `${m(f.target)} ÷ 10` }
        : { label: 'First number to find', value: 'Your price', how: 'quote three people and see what they accept' });
  }
  return out;
}

interface Parts { time: string; rhythm: (title: string, i: number, mins?: number) => Move['add']; review: Move; follow: Move; numbers: Move; goal: Move; capacity: Move | false; focus: Move | false; delivery: Move | false; price: Move | false }

function parts(f: F, ctx: Ctx): Parts {
  const per = clamp(Math.round((selling(f.type, f.hours) * 60) / (f.days.length + 1) / 15) * 15, 30, 180);
  const rhythm = (title: string, i: number, mins = per): Move['add'] => ({ kind: 'event', title, days: i === 0 ? f.days : [f.days[i % f.days.length]], start: f.start, mins, cat: 'work' });
  const last = f.days[f.days.length - 1];
  return {
    time: at(f.start, ctx),
    rhythm,
    review: { title: 'Look at the numbers weekly', detail: `Write four: people reached, ${f.w.talks}, sales, money in.`, add: { kind: 'event', title: 'Business numbers', days: [last], start: f.start, mins: 20, cat: 'work' } },
    follow: { title: 'Follow up twice', detail: 'Most yeses come after the first message. Ask again after three days and after ten, then let it go politely.', add: { kind: 'habit', name: 'Follow up with one person', days: f.days, area: 'work', slot: 4 } },
    numbers: f.fn
      ? { title: `Work to ${plural(f.fn.sales, f.w.sale)} a month`, detail: `That is roughly ${f.fn.reachWeek} ${f.w.reach} each week.`, because: 'This comes from your target and price', add: { kind: 'task', title: 'Check the price and close rate against real sales', inDays: 30, pri: 2 } }
      : { title: 'Find your two numbers', detail: 'What you want to earn in a month, and what one sale is worth. The plan sharpens once you have both.', add: { kind: 'task', title: 'Set an income target and a price', inDays: 5, pri: 1 } },
    goal: { title: 'Make it a 90 day goal', detail: 'Short enough to see the end.', add: { kind: 'goal', title: f.fn ? `Reach ${plural(f.fn.sales, f.w.sale)} a month` : f.stage === 'idea' ? 'Get the first paying customer' : `Grow to a steady flow of ${f.w.sale}s`, area: 'work', steps: f.stage === 'idea' ? ['Talk to ten possible customers', 'Write the offer in two lines', 'Ask three people to pay', 'Deliver the first one'] : ['Count last month’s numbers', 'Run the weekly rhythm for four weeks', 'Ask five past customers what nearly stopped them', 'Change one thing and measure it'], ...(f.fn || f.now !== undefined ? { metric: { unit: `${f.w.sale}s a month`, from: f.now ?? 0, to: f.fn ? f.fn.sales : f.now! + Math.max(2, Math.round(f.now! * 0.2)) } } : {}) } },
    capacity: !!f.over && { title: 'This does not fit in your week yet', detail: `It needs about ${d1(f.deliverWeek! + f.sellWeek!)} hours and you have ${d1(f.hours)}. Raise the price, sell something quicker to deliver, or lower the target for now.`, because: `You said ${d1(f.deliver!)} hours to deliver each one`, add: { kind: 'task', title: 'Rework price or offer so the hours fit', inDays: 7, pri: 1 } },
    focus: f.block === 'focus' && { title: 'One offer, one kind of customer', detail: 'Park everything else in a list for 90 days.', because: 'You said you are spread across too much', add: { kind: 'task', title: 'Write the one offer and park the rest', inDays: 2, pri: 1 } },
    delivery: (f.block === 'delivery' || f.block === 'time' || f.stage === 'scaling') && { title: 'Write down how the work gets done', detail: 'A checklist for one delivery. Then drop, batch or hand off the slowest step.', because: f.block === 'time' ? 'You said time is the block' : f.block === 'delivery' ? 'You said delivery is the block' : 'You said you are stretched', add: { kind: 'task', title: 'Write the delivery checklist', inDays: 6, pri: 1 } },
    price: (f.block === 'price' || f.block === 'time' || !!f.over) && { title: f.type === 'shop' ? 'Raise a few prices a little' : 'Raise the price for new customers', detail: f.type === 'shop' ? 'Put two or three popular items up by a small step and watch what sells for two weeks.' : f.price ? `Try ${money(Math.round(f.price * 1.2), ctx)} on the next five quotes and count the yeses.` : 'Quote a fifth higher on the next five and count the yeses.', because: f.block === 'price' ? 'You said each sale earns too little' : undefined },
  };
}

function build(a: Answers, ctx: Ctx): PlanResult {
  const f = facts(a);
  const p = parts(f, ctx);
  const figs = figures(f, ctx);
  const no = (x: string) => f.hate.includes(x);
  const from = (x: string) => f.lead.includes(x);
  const local = f.type === 'shop';
  const sells = f.type === 'service' || f.type === 'freelance';
  const stages = (one: string, two: string, three: string) => [{ when: 'Days 1 to 30', what: one }, { when: 'Days 31 to 60', what: two }, { when: 'Days 61 to 90', what: three }];
  const dayText = `${dayNames(f.days)} at ${p.time}`;
  const make = (id: string, name: string, fits: string, sc: number, summary: string, own: Move[], st: { when: string; what: string }[]): Option => ({
    id, name, fits, score: sc, summary, figures: figs, stages: st,
    moves: moves(p.capacity, own[0], p.focus, ...own.slice(1), p.delivery, p.price, p.numbers, !local && p.follow, p.review, p.goal),
  });
  const block = (title: string, detail: string, event: string, i: number, because?: string): Move => ({ title, detail, because, add: p.rhythm(event, i) as Move['add'] });

  const all: Option[] = keep<Option>(
    f.stage === 'idea' && make('talk', 'Sell it before building it', 'An idea with no customers yet.', score(75, [[no('cold'), -10], [f.block === 'focus', 5]]),
      'Ten honest conversations and three asks for money, before any logo or website.',
      [block(`Customer conversations, ${dayText}`, 'Ask about the problem, what they do now and what it costs them. Do not pitch for the first ten minutes.', 'Customer conversations', 0, 'You said it is still an idea'),
        { title: 'Write the offer in two lines', detail: 'Who it is for, what they get, the price.', add: { kind: 'task', title: 'Write the two line offer', inDays: 2, pri: 1 } },
        { title: 'Ask three people to pay', detail: 'A deposit or a pre-order tells you more than praise does.', add: { kind: 'task', title: 'Ask three people for a paid yes', inDays: 14, pri: 1 } }],
      stages('Ten conversations.', 'Three paid yeses, delivered by hand.', 'Repeat what worked and write it down.')),
    !local && make('direct', 'Direct outreach', 'You want customers this month and can message people.',
      score(44, [[from('outreach'), 20], [f.block === 'leads', 14], [sells, 14], [f.stage === 'first' || f.stage === 'stuck', 8], [no('cold'), -40], [no('calls'), -5], [f.type === 'creator', -10], [f.block === 'delivery', -20]]),
      'A short, personal list each week, a plain message, two follow-ups.',
      [block(`Outreach block, ${dayText}`, f.fn ? `Aim for about ${f.fn.reachWeek} personal messages a week. Say why them, what you do and one question.` : 'Ten personal messages a week. Say why them, what you do and one question.', 'Outreach', 0, f.block === 'leads' ? 'You said not enough people ask' : undefined),
        { title: 'Build a list of 50', detail: 'Real names who have the problem you solve.', add: { kind: 'task', title: 'List 50 people or businesses to approach', inDays: 4, pri: 1 } },
        block(no('calls') ? 'Reply in writing' : 'Book the conversations', no('calls') ? 'Offer a written quote or a voice note instead of a call.' : 'Offer two times. A 20 minute call beats ten messages.', no('calls') ? 'Replies and quotes' : 'Sales calls', 1, no('calls') ? 'You would rather avoid calls' : undefined)],
      stages('List built, first messages sent.', 'Keep the pace and fix the message that gets no replies.', 'Drop the weakest group and double the best.')),
    make('referrals', 'Referrals from people you have', 'You would rather be introduced than approach strangers.',
      score(40, [[from('referrals'), 26], [no('cold'), 16], [no('posting'), 8], [f.stage === 'steady', 10], [f.stage === 'idea', -40], [f.block === 'closing', 6], [!!f.now && f.now >= 3, 8], [from('none'), -20]]),
      'Ask happy customers at the right moment, and make introducing you easy.',
      [block(`Past customers, ${dayText}`, 'Message three each week: how is it going, and who else might need this.', 'Check in with past customers', 0, no('cold') ? 'You would rather not approach strangers' : from('referrals') ? 'You said word of mouth already works' : undefined),
        { title: 'Write the message they can forward', detail: 'Three lines they can paste to a friend.', add: { kind: 'task', title: 'Write a forwardable introduction', inDays: 3, pri: 1 } },
        { title: 'Ask at delivery', detail: 'The day they are pleased is the day to ask for a name or a review.' },
        { title: 'Say thank you properly', detail: 'A note or a small favour for every introduction, sale or not.' }],
      stages('Message everyone who has bought.', 'Add the ask to every delivery.', 'Keep a list of who sends people and look after them.')),
    make('content', local ? 'Be findable and worth a visit' : 'Publish and let them come', 'You can post steadily and can wait a few months.',
      score(34, [[from('content'), 24], [f.type === 'creator', 28], [f.type === 'product', 10], [f.block === 'leads', 8], [f.hours >= 15, 6], [no('posting'), -45], [f.stage === 'idea', -20], [no('cold'), 6]]),
      local ? 'A complete map listing, fresh photos and reasons to come this week.' : 'One useful post a few times a week, each pointing to one offer.',
      [block(`Make posts, ${dayText}`, local ? 'Photograph today’s best thing. Two or three posts a week, with hours and location.' : 'Answer one real customer question per post. End with what to do next.', 'Make posts', 0, from('content') ? 'You said posting already brings people' : undefined),
        { title: local ? 'Fill in your map listing' : 'Fix your profile first', detail: local ? 'Hours, menu or price list, photos, phone. Ask regulars for a review.' : 'Who you help, what you sell, how to buy.', add: { kind: 'task', title: local ? 'Complete the map listing' : 'Rewrite your profile', inDays: 3, pri: 1 } },
        { title: 'Answer every reply the same day', detail: 'Replies are where sales start.' }],
      stages('Profile fixed, ten posts out.', 'Keep the two kinds that got replies.', 'Put the offer in every third post.')),
    make('partners', 'Partner with a neighbour', 'Someone else already has your customers.',
      score(38, [[local, 18], [no('cold'), 4], [no('posting'), 12], [f.block === 'leads', 10], [from('walkin'), 10], [f.type === 'product', 8], [f.stage === 'idea', -30], [f.block === 'delivery', -20]]),
      'Find businesses that serve the same people and swap something useful.',
      [block(`Partner time, ${dayText}`, 'Visit or message two possible partners a week with a clear swap: a sample, a shared offer, a referral fee.', 'Meet possible partners', 0),
        { title: 'List ten partners', detail: local ? 'The gym, the salon, the offices and societies within ten minutes.' : 'Anyone who sells to your customer before or after you do.', add: { kind: 'task', title: 'List ten possible partners', inDays: 4, pri: 1 } },
        { title: 'Make it easy to say yes', detail: 'You prepare the card, the text and the offer.' }],
      stages('Ten names, four talks.', 'Run one trial with the keenest.', 'Keep what brought paying customers.')),
    local && make('regulars', 'Turn visitors into regulars', 'A shop or food place with people already coming in.',
      score(52, [[from('walkin'), 20], [f.block === 'price', 10], [f.stage === 'steady' || f.stage === 'stuck', 10], [no('posting'), 6], [f.stage === 'idea', -40]]),
      'Raise how often people return and how much they take each time.',
      [block(`Regulars, ${dayText}`, 'Send one short note to your list: what is new, what is good today.', 'Message regulars', 0, from('walkin') ? 'You said people walk past and come in' : undefined),
        { title: 'Collect numbers with permission', detail: 'A card at the counter for updates and a small return reward.', add: { kind: 'task', title: 'Set up a regulars list', inDays: 5, pri: 1 } },
        { title: 'One add-on at the counter', detail: 'Suggest the same pairing to everyone for two weeks and count it.' }],
      stages('Start the list.', 'One reason to come back each week.', 'Compare repeat visits with month one.')),
    (f.block === 'closing' || f.block === 'price' || f.block === 'delivery' || f.stage === 'scaling' || f.stage === 'stuck') && make('offer', f.block === 'delivery' || f.stage === 'scaling' ? 'Fix the delivery before the funnel' : 'Sharpen the offer', 'More customers would not help until this is fixed.',
      score(46, [[f.block === 'closing', 34], [f.block === 'price', 36], [f.block === 'delivery', 40], [f.stage === 'scaling', 18], [f.stage === 'stuck', 8], [!!f.over, 10]]),
      f.block === 'delivery' || f.stage === 'scaling' ? 'Make each sale take less of you, then sell more.' : 'Make the offer easier to say yes to, and worth more.',
      [f.block === 'delivery' || f.stage === 'scaling'
        ? block(`System time, ${dayText}`, 'Time one delivery start to finish. Remove or template the slowest part each week.', 'Improve delivery', 0, 'You said the work itself is the squeeze')
        : block(`Offer time, ${dayText}`, 'Ask five people who said no what stopped them. Change the offer around the answer you hear twice.', 'Work on the offer', 0, f.block === 'closing' ? 'You said people ask and then do not buy' : f.block === 'price' ? 'You said each sale earns too little' : 'You said the business is stuck'),
        { title: 'Offer three sizes', detail: 'A small one, the one you want them to pick, and a full one.', add: { kind: 'task', title: 'Write three versions of the offer', inDays: 7, pri: 1 } },
        { title: 'Put the price and terms in writing', detail: 'What is included, what is not, and when payment is due.' }],
      stages('Find the leak.', 'Change one thing and count.', 'Return to finding customers with the better version.')),
  );

  return rank(all, keep<string>(
    !f.fn && 'Without a target and a price the funnel cannot be sized, so this gives the method. Add both for real numbers.',
    f.fn && 'Response and close rates here are starting guesses. Replace them with your own after a month.',
    f.fn && f.fn.reachWeek > 200 && `Reaching ${big(f.fn.reachWeek)} people a week is a lot. A higher price or a smaller first target is more realistic.`,
    'Check tax, registration and licence rules for your kind of business. Do not leave a paid job on projections alone.',
  ));
}

export const business = define({ domain: 'business', name: 'Business', promise: 'Your income target worked back to what to do each week.', minutes: 4, slot: 4, questions, build });

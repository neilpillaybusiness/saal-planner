import { define, one, many, numQ, opts, clamp, big, d1, roundTo, at, cap, moves, keep, rank, score, EVERY_DAY } from './shared';
import { list, num, str, type Answers, type Ctx, type Figure, type Move, type Option, type PlanResult, type Question } from './types';

const counting = (a: Answers) => str(a, 'harm') !== 'yes';
const questions: Question[] = [
  one('aim', 'What do you want from food?', opts(['lose', 'Lose some weight'], ['muscle', 'Build muscle'], ['energy', 'Steadier energy'], ['better', 'Eat better, no weight goal'])),
  one('harm', 'Do numbers around food make things worse for you?', opts(['yes', 'Yes, leave numbers out'], ['skip', 'No, but I would rather not count'], ['show', 'No, show me the numbers']), { help: 'Some people find counting hard on them. Either answer is fine.' }),
  many('flags', 'Does any of this apply?', opts(['pregnant', 'Pregnant'], ['feeding', 'Breastfeeding'], ['diabetes', 'Diabetes'], ['kidney', 'Kidney disease'], ['heart', 'Heart condition'], ['eating', 'An eating disorder, now or in the past'], ['none', 'None of these'])),
  numQ('age', 'Age', 10, 100, { unit: 'years', optional: true }),
  one('sex', 'Sex, for the energy formula', opts(['f', 'Female'], ['m', 'Male']), { optional: true, when: counting }),
  numQ('height', 'Height', 120, 220, { unit: 'cm', optional: true, when: counting }),
  numQ('weight', 'Weight', 30, 250, { unit: 'kg', optional: true, when: counting, preset: (c) => c.avg.weight }),
  one('activity', 'A normal day', opts(['desk', 'Mostly sitting'], ['feet', 'On my feet a lot'], ['active', 'Physical work or daily training'])),
  numQ('exercise', 'Minutes of exercise on a typical day', 0, 240, { unit: 'minutes', step: 10 }),
  one('climate', 'The weather where you are', opts(['mild', 'Mild or cool'], ['hot', 'Hot or humid much of the time'])),
  one('diet', 'How do you eat?', opts(['veg', 'Vegetarian'], ['vegan', 'Vegan'], ['egg', 'Vegetarian plus eggs'], ['nonveg', 'Meat or fish too'], ['jain', 'Jain'])),
  numQ('meals', 'Meals on a usual day', 1, 6, { unit: 'meals' }),
  one('cook', 'Time you can give to cooking on a weekday', opts(['none', 'Almost none'], ['short', 'About 20 minutes'], ['long', '40 minutes or more'])),
  one('out', 'Eating out or ordering in', opts(['rare', 'Once a week or less'], ['some', 'A few times a week'], ['often', 'Most days'])),
  one('trouble', 'When does it usually go wrong?', opts(['late', 'Late at night'], ['evening', 'Early evening, before dinner'], ['breakfast', 'I skip breakfast'], ['weekend', 'Weekends'], ['none', 'No particular time'])),
  one('drink', 'Alcohol', opts(['never', 'None'], ['some', 'Now and then'], ['often', 'Several times a week'])),
];

export const mifflin = (kg: number, cm: number, age: number, sex: string) =>
  10 * kg + 6.25 * cm - 5 * age + (sex === 'm' ? 5 : sex === 'f' ? -161 : -78);
const FACTOR: Record<string, number> = { desk: 1.35, feet: 1.5, active: 1.7 };

const SOURCES: Record<string, string> = {
  veg: 'dal, curd, paneer, chana, rajma, soya chunks and milk',
  vegan: 'dal, chana, rajma, tofu, soya chunks and peanuts',
  egg: 'eggs, dal, curd, paneer, chana and soya chunks',
  nonveg: 'eggs, chicken, fish, curd, dal and chana',
  jain: 'moong and other dals, curd, paneer, chana and milk',
};

function facts(a: Answers) {
  const flags = list(a, 'flags');
  const age = num(a, 'age') || undefined;
  const kg = num(a, 'weight') || undefined;
  const cm = num(a, 'height') || undefined;
  const sex = str(a, 'sex');
  const aim = str(a, 'aim', 'better');
  /* An eating disorder history takes numbers out, whatever else was picked (NICE NG69, 2017). */
  const harm = str(a, 'harm') === 'yes' || flags.includes('eating');
  const numbers = str(a, 'harm') === 'show' && !harm;
  const bmi = kg && cm ? kg / (cm / 100) ** 2 : undefined;
  const minor = age !== undefined && age < 18;
  /* An unknown age is treated as possibly a child: no amounts at all. */
  const adult = age !== undefined && !minor;
  const older = age !== undefined && age >= 65;
  const pregnant = flags.includes('pregnant');
  const feeding = flags.includes('feeding');
  const diabetes = flags.includes('diabetes');
  const askDoctor = flags.includes('kidney') || flags.includes('heart');
  /* No calorie figures without consent, for children, in pregnancy, breastfeeding or kidney disease. */
  const kcalOk = numbers && adult && !pregnant && !feeding && !flags.includes('kidney') && !!(kg && cm);
  /* No weight-loss target in any of these. BMI 23 is the lowest overweight line, used for South Asian and other groups (NICE NG246, 2025). */
  const blocked = minor || older || pregnant || feeding || askDoctor || diabetes || (bmi !== undefined && bmi < 23);
  const canLose = aim === 'lose' && !harm && !blocked && adult && bmi !== undefined;
  const exercise = num(a, 'exercise');
  const activity = str(a, 'activity');
  let tdee: number | undefined, target: number | undefined, deficit = 0;
  /* Below these, diets count as low-energy and need supervision (NICE NG246, 2025: 800 to 1,200 kcal). */
  const floor = sex === 'f' ? 1200 : 1500;
  if (kcalOk) {
    /* The active factor already counts daily training, so minutes are not added twice. */
    tdee = roundTo(mifflin(kg!, cm!, age!, sex) * (FACTOR[activity] ?? 1.35) + (activity === 'active' ? 0 : exercise * 3), 10);
    /* If the estimate is under the floor, give no number: the floor would be a surplus, the estimate too low. */
    if (tdee >= floor) {
      /* No surplus either where a doctor should set the change. */
      target = aim === 'muscle' && !diabetes && !askDoctor ? tdee + 250 : tdee;
      if (canLose) target = Math.max(floor, Math.ceil((tdee - Math.min(500, tdee * 0.2)) / 10) * 10);
      deficit = canLose ? tdee - target : 0;
    }
  }
  /* Above a BMI of 30, protein is worked from an adjusted weight so it does not balloon. */
  const ideal = cm ? 25 * (cm / 100) ** 2 : undefined;
  const adjusted = bmi !== undefined && bmi > 30;
  const protKg = kg && adjusted ? Math.round(ideal! + 0.25 * (kg - ideal!)) : kg;
  /* 0.83 g/kg is the adult reference (EFSA, 2012); 1.0 to 1.2 for older adults (ESPEN, 2014); up to 1.6 for muscle (ISSN, 2017). */
  const perKg = pregnant || feeding ? 1.1 : aim === 'muscle' ? 1.6 : canLose ? 1.4 : older ? 1.2 : 1;
  const protein = numbers && adult && !askDoctor && protKg ? Math.min(180, roundTo(protKg * perKg, 5)) : undefined;
  /* Pregnancy and breastfeeding extras: 300 and 700 ml (EFSA, 2010). */
  const extra = roundTo((exercise / 30) * 350 + (str(a, 'climate') === 'hot' ? 500 : 0) + (pregnant ? 300 : 0) + (feeding ? 700 : 0), 50);
  /* A rough drinking guide, held between 1.5 and 3.5 litres. NHS (2023) suggests 6 to 8 glasses; heart and kidney limits come from a doctor. */
  const water = numbers && adult && !askDoctor ? clamp(roundTo((kg ? kg * 30 : 2000) + extra, 100), 1500, 3500) : undefined;
  const noLoss = aim === 'lose' && (blocked || (!harm && (!adult || bmi === undefined || (tdee !== undefined && tdee <= floor))));
  return {
    flags, age, kg, sex, activity, aim, harm, numbers, bmi, minor, adult, older, pregnant, feeding, diabetes, askDoctor, tdee, target, deficit, floor, protKg, adjusted, perKg, protein, water, extra, exercise,
    diet: str(a, 'diet', 'veg'), meals: num(a, 'meals', 3), cook: str(a, 'cook', 'short'), out: str(a, 'out', 'some'), trouble: str(a, 'trouble', 'none'), drink: str(a, 'drink', 'never'), hot: str(a, 'climate') === 'hot',
    noLoss,
  };
}
type F = ReturnType<typeof facts>;

function figures(f: F, mode: string): Figure[] {
  const out: Figure[] = [];
  if (mode === 'numbers' && f.target !== undefined) {
    out.push({ label: 'Energy a day', value: `${big(f.target)} kcal`, how: `10 × ${d1(f.kg!)} kg + 6.25 × height − 5 × ${f.age} ${f.sex === 'm' ? '+ 5' : f.sex === 'f' ? '− 161' : '− 78 (sex not given, so midway)'}, times an activity factor${!f.exercise ? '' : f.activity === 'active' ? ', which already counts daily training,' : ', with 3 a minute of exercise added,'} is about ${big(f.tdee!)}${f.deficit ? `, less ${big(f.deficit)}` : f.target > f.tdee! ? `, plus ${big(f.target - f.tdee!)}` : ''}` });
    out.push({ label: 'Fibre a day', value: `${Math.round((f.target / 1000) * 14)} g`, how: `14 g × ${d1(f.target / 1000)} thousand kcal` });
    if (f.deficit > 0) out.push({ label: 'Likely change', value: `about ${d1((f.deficit * 7) / 7700)} kg a week`, how: `${big(f.deficit)} × 7 days ÷ 7,700 per kg of fat. It will wobble and slow over time` });
    else if (f.aim === 'muscle' && f.target > f.tdee!) out.push({ label: 'Likely change', value: 'about 1 kg a month at most', how: 'muscle builds slowly, and only with strength training' });
  }
  if (f.protein !== undefined) out.push({ label: 'Protein a day', value: `${f.protein} g`, how: `${f.protKg} kg${f.adjusted ? ' (adjusted weight)' : ''} × ${d1(f.perKg)} g, about ${Math.round(f.protein / Math.max(1, f.meals))} g a meal` });
  if (f.water !== undefined) out.push({ label: 'Water a day', value: `${d1(f.water / 1000)} litres`, how: `${f.kg ? `${d1(f.kg)} kg × 30 ml` : 'a 2,000 ml base'}${f.extra ? ` + ${big(f.extra)} ml for ${keep<string>(f.exercise > 0 && 'exercise', f.hot && 'heat', (f.pregnant || f.feeding) && 'pregnancy or feeding').join(' and ')}` : ''}` });
  out.push({ label: 'Plate at main meals', value: 'Half vegetables', how: `the other half split between protein and grains${f.aim === 'muscle' ? ', with extra grain on training days' : ''}` });
  out.push({ label: 'Eating times', value: `${Math.max(3, f.meals)} a day`, how: f.meals < 3 ? `you eat ${f.meals} now, and gaps tend to end in overeating` : `you already eat ${f.meals}, so keep the times steady` });
  if (out.length < 3) out.push({ label: 'Changes to start with', value: 'One', how: 'one habit for two weeks before adding the next' });
  return out;
}

function parts(f: F, ctx: Ctx) {
  const src = SOURCES[f.diet] ?? SOURCES.veg;
  const troubles: Record<string, Move> = {
    late: { title: 'Close the kitchen after dinner', detail: 'Eat a proper dinner, then brush your teeth. If you are truly hungry later, have curd or fruit, sitting down.', because: 'You said late nights are where it goes wrong', add: { kind: 'event', title: 'Dinner', days: EVERY_DAY, start: 1170, mins: 30, cat: 'family' } },
    evening: { title: `A planned snack at ${at(1020, ctx)}`, detail: f.diet === 'vegan' ? 'Roasted chana or peanuts with fruit. Arriving at dinner starving is the thing to avoid.' : 'Curd, roasted chana or fruit with nuts. Arriving at dinner starving is the thing to avoid.', because: 'You said the early evening is hard', add: { kind: 'event', title: 'Planned snack', days: [1, 2, 3, 4, 5], start: 1020, mins: 15, cat: 'me' } },
    breakfast: { title: 'A breakfast that takes five minutes', detail: f.diet === 'vegan' ? 'Soaked oats with soya milk and nuts, made the night before.' : f.diet === 'egg' || f.diet === 'nonveg' ? 'Two boiled eggs and fruit, or curd and soaked oats.' : 'Curd with soaked oats and fruit, or milk and a handful of nuts.', because: 'You said breakfast gets skipped', add: { kind: 'habit', name: 'Eat something within an hour of waking', tiny: 'A fruit and a few nuts', area: 'body', slot: 2 } },
    weekend: { title: 'Keep the weekday shape on weekends', detail: 'Same first meal, one meal out that you chose ahead and enjoy, then back to normal at the next one.', because: 'You said weekends are where it goes wrong', add: { kind: 'event', title: 'Plan the weekend meals', days: [5], start: 1080, mins: 15, cat: 'me' } },
    none: { title: 'Same meal times most days', detail: 'Regular times make hunger predictable and choices easier.', add: { kind: 'habit', name: 'Lunch at a set time', area: 'body', slot: 2 } },
  };
  const cook: Move = f.cook === 'none'
    ? { title: 'Stock things that need no cooking', detail: `${f.diet === 'vegan' ? 'Roasted chana, tofu, fruit, nuts and ready whole grain bread.' : 'Curd, roasted chana, fruit, nuts and ready whole grain bread.'} Keep them at eye level.`, because: 'You said there is almost no time to cook', add: { kind: 'task', title: 'Shop for no-cook food', inDays: 2, pri: 2 } }
    : { title: f.cook === 'long' ? 'Cook once, eat three times' : 'Do one batch on Sunday', detail: `A pot of dal or beans, chopped vegetables and a cooked grain${f.diet === 'jain' ? ', using no root vegetables,' : ''} carry you to Wednesday.`, because: f.cook === 'short' ? 'You said weekdays leave about 20 minutes' : undefined, add: { kind: 'event', title: 'Batch cook', days: [0], start: 1020, mins: f.cook === 'long' ? 90 : 45, cat: 'me' } };
  const out: Move | false = f.out !== 'rare' && { title: 'Order in this order', detail: 'A protein dish first, then a vegetable, then the bread or rice. Water on the table before anything else.', because: f.out === 'often' ? 'You said you eat out most days' : 'You said you eat out a few times a week' };
  const drink: Move | false = f.drink !== 'never' && (f.pregnant || f.feeding || f.minor
    ? { title: 'No alcohol for now', detail: f.minor ? 'It is best left alone at your age.' : 'None is the safe amount in pregnancy. If breastfeeding, ask your doctor.' }
    : { title: f.drink === 'often' ? 'Three dry days a week' : 'Decide the number before you start', detail: 'Eat first, and alternate each drink with water.', because: f.drink === 'often' ? 'You said you drink several times a week' : undefined, add: f.drink === 'often' ? { kind: 'habit', name: 'Alcohol-free day', per: 3, area: 'body', slot: 7 } : undefined });
  const water: Move = f.askDoctor
    ? { title: 'Ask your doctor how much to drink', detail: 'With a kidney or heart condition, more water is not always better. Follow their number.', add: { kind: 'task', title: 'Ask the doctor about fluid and diet limits', inDays: 7, pri: 1 } }
    : f.water === undefined
    ? { title: 'Keep a bottle in sight', detail: 'Drink through the day, more when it is hot or you are active. Pale yellow pee is a good sign.', add: { kind: 'habit', name: 'A glass of water with each meal', area: 'body', slot: 4 } }
    : { title: `About ${d1(f.water / 1000)} litres of water`, detail: f.hot ? 'Start with a glass on waking and drink ahead of the heat.' : 'A glass on waking and one before each meal gets you most of the way.', because: f.hot ? 'You said it is hot where you are' : f.exercise >= 30 ? `You said you exercise ${f.exercise} minutes a day` : undefined, add: { kind: 'target', key: 'water', value: f.water, label: `${d1(f.water / 1000)} L water` } };
  const protein: Move = f.askDoctor
    ? { title: 'Get your protein amount from your doctor', detail: 'Do not raise protein on your own with a kidney or heart condition.' }
    : { title: 'Protein at every meal', detail: `${cap(src)}. ${f.diet === 'vegan' ? 'Ask about vitamin B12, which plants do not supply.' : 'Pick two you like and keep them stocked.'}`, add: f.protein !== undefined ? { kind: 'target', key: 'protein', value: f.protein, label: `${f.protein} g protein` } : { kind: 'habit', name: 'Protein at every meal', tiny: 'At one meal', area: 'body', slot: 1 } };
  const veg: Move = { title: 'Two vegetables a day, different colours', detail: f.diet === 'jain' ? 'Gourds, greens in season, beans, capsicum, tomato. Add one fruit.' : 'Whatever is in season and cheap. Add one fruit.', add: { kind: 'habit', name: 'Vegetables at two meals', tiny: 'At one meal', area: 'body', slot: 3 } };
  const sugarCare: Move | false = f.flags.includes('diabetes') && { title: 'Pair grains with protein or fibre', detail: 'Keep grain portions steady from day to day, and check with your doctor before changing meals if you take medicine for sugar.', because: 'You said you have diabetes' };
  const noLoss: Move | false = f.noLoss && { title: 'No weight-loss target', detail: f.minor ? 'You are still growing. Regular meals and being active matter far more than a number on a scale.' : f.pregnant || f.feeding ? 'This is not the time to eat less. Eat regularly and let your doctor watch your weight.' : f.askDoctor || f.diabetes ? 'With your condition, ask your doctor before eating less. This plan keeps you fed.' : f.older ? 'From 65, losing weight can cost muscle. Ask your doctor first.' : f.bmi !== undefined && f.bmi < 18.5 ? 'Your weight is below the healthy range for your height. Please speak to a doctor before changing how you eat.' : f.bmi !== undefined && f.bmi < 23 ? 'Your weight is already at or near a healthy level for your height, so this plan keeps you fed.' : f.adult && f.bmi !== undefined ? 'Your estimated daily need is already low, so eating less is not advised without a dietitian.' : 'Without your age, height and weight, no weight-loss target can be set safely.', because: 'You asked to lose weight' };
  const enjoy: Move = { title: 'Keep one thing you love', detail: 'Plan it in and eat it sitting down. A plan with no favourite food in it does not last.' };
  return { trouble: troubles[f.trouble] ?? troubles.none, cook, out, drink, water, protein, veg, sugarCare, noLoss, enjoy };
}

function build(a: Answers, ctx: Ctx): PlanResult {
  const f = facts(a);
  const p = parts(f, ctx);
  const aimLoss = f.aim === 'lose' && !f.noLoss && !f.harm;
  const muscle = f.aim === 'muscle';
  const kcalMove: Move | false = f.target !== undefined && { title: `Aim near ${big(f.target)} kcal`, detail: 'Treat it as a middle, not a limit. A weekly average within 100 or so is on target.', because: 'You asked to see numbers', add: { kind: 'target', key: 'kcal', value: f.target, label: `${big(f.target)} kcal` } };
  const stages = [
    { when: 'Weeks 1 and 2', what: 'The first two moves only.' },
    { when: 'Weeks 3 and 4', what: 'Add the water and vegetable habits.' },
    { when: 'Week 5 onward', what: f.harm ? 'Keep what felt easy and drop what did not.' : aimLoss ? 'Check your weight trend over two weeks, not single days.' : 'Keep what felt easy and drop what did not.' },
  ];

  const all: Option[] = keep<Option>(
    f.target !== undefined && {
      id: 'numbers', name: 'By the numbers', fits: 'You like a target and do not mind logging for a few weeks.',
      score: score(60, [[f.aim === 'lose' && aimLoss, 30], [f.aim === 'muscle', 24], [f.cook === 'long', 6], [f.out === 'often', -12], [f.trouble !== 'none', -4], [f.aim === 'better', -15], [f.aim === 'energy', -18]]),
      summary: f.deficit > 0 ? `About ${big(f.target)} kcal a day, a gentle cut, with protein and fibre held up.` : muscle && f.target > f.tdee! ? `About ${big(f.target)} kcal a day, a small surplus, with strength training doing the rest.` : `About ${big(f.target)} kcal a day, which roughly matches what you use.`,
      figures: figures(f, 'numbers'), moves: moves(kcalMove, p.protein, p.trouble, p.cook, p.sugarCare, p.water, p.veg, p.out, p.drink, p.enjoy), stages,
    },
    {
      id: 'plate', name: 'The plate method', fits: 'No counting or weighing. Works at home, at work and at a restaurant.',
      score: score(50, [[!f.numbers, 14], [f.harm, 10], [f.out === 'often', 18], [f.cook === 'none', 8], [f.aim === 'better', 14], [f.flags.includes('diabetes'), 10], [f.aim === 'muscle', -8]]),
      summary: 'Half the plate vegetables, a quarter protein, a quarter rice or roti. That one picture does most of the work.',
      figures: figures(f, 'plate'), moves: moves(p.noLoss, { title: 'Build the plate', detail: `Half vegetables, a quarter protein, a quarter grain.${aimLoss ? ' Serve once, wait ten minutes before more.' : ''}`, because: f.harm ? 'You asked to leave numbers out' : undefined, add: { kind: 'habit', name: 'One balanced plate', area: 'body', slot: 3 } }, p.trouble, p.sugarCare, p.out, p.cook, p.water, p.veg, p.drink, p.enjoy), stages,
    },
    f.askDoctor ? {
      id: 'simple', name: 'Simple home cooking', fits: 'You want easy changes while your doctor sets the limits.',
      score: score(44, [[f.cook !== 'none', 8], [f.out === 'often', -6], [f.aim === 'better', 6]]),
      summary: 'More plain home food and vegetables, with your doctor’s limits coming first.',
      figures: figures(f, 'simple'), moves: moves(p.noLoss, p.cook, p.protein, p.water, p.veg, p.trouble, p.sugarCare, p.out, p.drink, p.enjoy), stages,
    } : {
      id: 'protein', name: 'Protein first', fits: 'You want one rule that keeps you full and helps muscle.',
      score: score(44, [[f.aim === 'muscle', 36], [aimLoss, 14], [f.exercise >= 30, 8], [f.diet === 'veg' || f.diet === 'jain' || f.diet === 'vegan', 8], [f.aim === 'energy', 6]]),
      summary: 'Decide the protein for each meal first and let the rest of the plate follow.',
      figures: figures(f, 'protein'), moves: moves(p.noLoss, p.protein, { title: 'Start each meal with the protein', detail: 'Eat it before the bread or rice.', add: { kind: 'task', title: 'Write a protein for each meal of the week', inDays: 2, pri: 2 } }, p.cook, p.trouble, p.sugarCare, p.water, p.veg, p.out, p.drink), stages,
    },
    {
      id: 'rhythm', name: 'Meal rhythm', fits: 'The trouble is when you eat more than what you eat.',
      score: score(38, [[f.trouble !== 'none', 28], [f.meals < 3, 18], [f.aim === 'energy', 26], [f.harm, 14], [f.trouble === 'none', -10], [f.aim === 'muscle', -10]]),
      summary: `${Math.max(3, f.meals)} eating times a day at steady hours, with a plan for your hard spot.`,
      figures: figures(f, 'rhythm'), moves: moves(p.noLoss, p.trouble, { title: 'Set your meal times', detail: `First meal by ${at(540, ctx)}, lunch near ${at(780, ctx)}, dinner by ${at(1200, ctx)}. Shift them to suit your day, then hold them.`, because: f.meals < 3 ? `You said you eat ${f.meals === 1 ? 'once' : 'twice'} a day` : undefined, add: { kind: 'habit', name: 'Meals roughly on time', tiny: 'Lunch on time', area: 'body', slot: 2 } }, p.sugarCare, p.water, p.cook, p.veg, p.out, p.drink, p.enjoy), stages,
    },
  );

  return rank(all, keep<string>(
    f.harm && 'If food or your body takes up a lot of your thinking, please talk to a doctor or a counsellor who knows eating difficulties. You do not have to be very unwell to ask.',
    (f.pregnant || f.feeding) && 'Pregnancy and breastfeeding change what you need. Check any change of diet with your doctor or midwife.',
    f.askDoctor && 'With a kidney or heart condition, your doctor’s limits on fluid, salt and protein come first. No targets are set for those here.',
    f.flags.includes('eating') && 'Because you mentioned an eating disorder, numbers are left out. Please plan changes with someone who is treating or has treated you.',
    f.age === undefined && !f.harm && 'Without your age, no energy, protein or water amounts are set.',
    f.older && 'From 65, check with your doctor before changing how much you eat.',
    f.flags.includes('diabetes') && 'With diabetes, changing meals can change how your medicine works. Talk to your doctor first.',
    f.minor && 'Under 18, growing comes first. Ask a parent or doctor before changing how much you eat.',
    f.aim === 'lose' && f.bmi !== undefined && f.bmi < 23 && !f.harm && 'No weight-loss target is set for your height and weight. Speak to a doctor if you feel you need one.',
    'General food guidance, not a diet prescription. See a dietitian for allergies, illness or sudden weight change.',
  ));
}

export const food = define({ domain: 'food', name: 'Food and water', promise: 'A way of eating you can keep, with or without numbers.', minutes: 4, slot: 2, questions, build });

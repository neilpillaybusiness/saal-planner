export type Joint = 'knees' | 'wrists' | 'back';
export type Gear = 'none' | 'dumbbells' | 'band';
export type Focus = 'full' | 'legs' | 'push' | 'core' | 'gentle' | 'cardio';
export type Level = 1 | 2 | 3;
export interface Move {
  id: string; name: string; focus: Focus[]; level: Level; /** needs a dumbbell or a band */ weighted?: boolean; needs?: string;
  stress: Joint[]; kind: 'reps' | 'hold' | 'time'; /** seconds for one repetition of the animation */ pace: number; each?: boolean;
  cues: [string, string]; easier: string; harder: string;
}
const m = (id: string, name: string, focus: Focus[], level: Level, stress: Joint[], kind: Move['kind'], pace: number, cues: [string, string], easier: string, harder: string, extra: Partial<Move> = {}): Move => ({ id, name, focus, level, stress, kind, pace, cues, easier, harder, ...extra });

export const MOVES: Move[] = [
  m('squat', 'Squat', ['full', 'legs'], 1, ['knees'], 'reps', 3, ['Sit your hips back and down, chest up.', 'Push the floor away through your whole foot.'], 'Sit down to a chair and stand up again.', 'Hold at the bottom for three seconds.'),
  m('pushup', 'Push-up', ['full', 'push'], 2, ['wrists'], 'reps', 3, ['Keep one straight line from head to heels.', 'Lower your chest between your hands, elbows angled back.'], 'Knee push-up, or hands on a kitchen counter.', 'Take three seconds on the way down.'),
  m('kneepushup', 'Knee push-up', ['full', 'push'], 1, ['wrists'], 'reps', 3, ['Knees down, hips in line with your shoulders.', 'Lower slowly, then press the floor away.'], 'Press against a wall, standing.', 'Full push-up from your toes.'),
  m('lunge', 'Reverse lunge', ['full', 'legs'], 2, ['knees'], 'reps', 3.6, ['Step back and drop the back knee toward the floor.', 'Drive up through the front heel.'], 'Hold a chair back and go half as deep.', 'Hold the bottom for two seconds.', { each: true }),
  m('bridge', 'Glute bridge', ['full', 'legs', 'gentle'], 1, [], 'reps', 3, ['Feet flat, close enough to nearly touch with your fingertips.', 'Squeeze to lift your hips, without arching your lower back.'], 'Lift only halfway.', 'Straighten one leg and use the other.'),
  m('jack', 'Jumping jack', ['full', 'cardio'], 1, ['knees'], 'time', 1.3, ['Land softly with soft knees.', 'Reach all the way overhead.'], 'Step one foot out at a time, no jump.', 'Go quicker and stay light on your feet.'),
  m('climber', 'Mountain climber', ['full', 'core', 'cardio'], 2, ['wrists'], 'time', 1.1, ['Shoulders over hands, hips level.', 'Bring one knee toward your chest, then swap.'], 'Step the feet in slowly, hands on a chair seat.', 'Drive faster without letting your hips bounce.'),
  m('plank', 'Plank', ['full', 'core'], 1, ['back'], 'hold', 4, ['Elbows under shoulders, forearms flat.', 'Brace your middle and keep breathing.'], 'Rest your knees on the floor.', 'Lift one foot a few centimetres.'),
  m('sideplank', 'Side plank', ['core'], 2, ['wrists'], 'hold', 4, ['Elbow directly under your shoulder.', 'Lift your hips until you make a straight line.'], 'Bend your knees and rest them on the floor.', 'Lift the top leg.', { each: true }),
  m('deadbug', 'Dead bug', ['core', 'gentle'], 1, [], 'reps', 6, ['Keep your lower back gently on the floor.', 'Reach the opposite arm and leg away, slowly.'], 'Move only the legs.', 'Pause for two seconds at full reach.'),
  m('birddog', 'Bird dog', ['core', 'gentle'], 1, ['wrists', 'knees'], 'reps', 6, ['Reach long rather than high.', 'Keep your hips level, as if balancing a cup on your back.'], 'Lift only the arm or only the leg.', 'Touch elbow to knee between reaches.'),
  m('superman', 'Superman', ['core', 'full'], 2, ['back'], 'reps', 3, ['Lift arms and legs a little off the floor.', 'Look down so your neck stays long.'], 'Lift arms only, or legs only.', 'Hold each lift for three seconds.'),
  m('wallsit', 'Wall sit', ['legs'], 1, ['knees'], 'hold', 4, ['Back flat against the wall, feet forward.', 'Knees over ankles, not past your toes.'], 'Sit higher up the wall.', 'Sit until your thighs are level and hold longer.', { needs: 'a wall' }),
  m('calf', 'Calf raise', ['legs', 'gentle'], 1, [], 'reps', 2.6, ['Rise straight up onto the balls of your feet.', 'Lower slowly.'], 'Hold a wall for balance.', 'Do one leg at a time.'),
  m('highknees', 'High knees', ['cardio'], 2, ['knees'], 'time', 1.2, ['Bring knees to hip height.', 'Stay tall and pump your arms.'], 'March on the spot.', 'Quicken the pace.'),
  m('burpee', 'Burpee without the jump', ['full', 'cardio'], 2, ['wrists', 'knees', 'back'], 'reps', 5, ['Hands down, step or hop back to a straight plank.', 'Bring your feet in, then stand tall.'], 'Step back one foot at a time, hands on a chair.', 'Add a push-up in the plank.'),
  m('dip', 'Chair tricep dip', ['push'], 2, ['wrists'], 'reps', 3, ['Use a sturdy chair against a wall.', 'Elbows point back; lower until comfortable.'], 'Bend your knees more and go shallow.', 'Straighten your legs.', { needs: 'a sturdy chair' }),
  m('hinge', 'Good morning', ['full', 'legs', 'gentle'], 1, ['back'], 'reps', 3.4, ['Push your hips back with a flat back.', 'Soft knees. Stand up by squeezing your glutes.'], 'Go only as far as your hamstrings allow.', 'Take four seconds to lower.'),
  m('row', 'Bent-over row', ['full', 'push'], 1, ['back'], 'reps', 3, ['Hinge forward with a flat back.', 'Pull your elbows toward your hips.'], 'Rest a hand and knee on a chair, one arm at a time.', 'Pause at the top.', { weighted: true }),
  m('press', 'Shoulder press', ['full', 'push'], 1, ['back'], 'reps', 3, ['Start with hands at shoulder height.', 'Press up without leaning back.'], 'Sit down and use lighter weights.', 'Press one arm at a time.', { weighted: true }),
  m('curl', 'Bicep curl', ['push'], 1, [], 'reps', 3, ['Elbows stay by your sides.', 'Lower all the way, slowly.'], 'Use lighter weights.', 'Take four seconds to lower.', { weighted: true }),
  m('rdl', 'Romanian deadlift', ['full', 'legs'], 2, ['back'], 'reps', 3.4, ['Slide the weights down your thighs as your hips go back.', 'Flat back; stop before it rounds.'], 'Do it without weight.', 'Balance on one leg.', { weighted: true }),
  m('catcow', 'Cat-cow', ['gentle', 'core'], 1, ['wrists', 'knees'], 'time', 6, ['Breathe out and round your back.', 'Breathe in and let your belly drop.'], 'Do it sitting, hands on knees.', 'Move one section of your spine at a time.'),
  m('child', "Child's pose", ['gentle'], 1, ['knees'], 'hold', 6, ['Sit back toward your heels.', 'Arms long, forehead resting, breathe slowly.'], 'Put a cushion between heels and hips.', 'Walk your hands to each side.'),
  m('fold', 'Standing forward fold', ['gentle'], 1, ['back'], 'hold', 6, ['Fold from the hips with soft knees.', 'Let your head hang heavy.'], 'Rest your hands on a chair seat.', 'Straighten your legs a little more.'),
  m('hipflexor', 'Hip flexor stretch', ['gentle'], 1, ['knees'], 'hold', 6, ['Back knee down, tuck your hips under.', 'Ease forward until the front of the back hip stretches.'], 'Fold a towel under the back knee.', 'Raise the arm on the kneeling side.', { each: true }),
  m('stepup', 'Step-up', ['legs', 'cardio'], 2, ['knees'], 'reps', 3.6, ['Put your whole foot on the step.', 'Stand up through the top leg, then step down softly.'], 'Use a lower step and hold a rail.', 'Carry weights.', { each: true, needs: 'a low step' }),
];
export const moveOf = (id: string): Move => MOVES.find((x) => x.id === id) ?? MOVES[0];

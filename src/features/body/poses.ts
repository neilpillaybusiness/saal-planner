import type { Limb, Pose, View } from './figure-math';

export interface Anim { view: View; keys: Pose[]; /** the two positions shown side by side when motion is reduced */ pair: [number, number]; prop?: 'wall' | 'chair' | 'step' }
const arms = (a: Limb): Pick<Pose, 'na' | 'fa'> => ({ na: a, fa: a });
const P = (p: Pose) => p;
const side = (keys: Pose[], pair: [number, number] = [0, 1], prop?: Anim['prop']): Anim => ({ view: 'side', keys, pair, prop });
const front = (keys: Pose[], pair: [number, number] = [0, 1]): Anim => ({ view: 'front', keys, pair });

const stand = P({ hip: [0, -90], torso: -90, nl: [2, -5, 1], fl: [-4, -5, 1], ...arms([94, 84]) });
const hang = P({ hip: [0, -90], torso: -90, nl: [2, -5, 1], fl: [-4, -5, 1], ...arms([91, 88]) });
/** High plank over planted hands and toes. */
const top = P({ hip: [0, -41], torso: -21, nl: [-80, -10, 1], fl: [-83, -10, 1], na: [50, -5, -1], fa: [45, -5, -1], nf: 40, ff: 40 });
const low = P({ ...top, hip: [6, -18], torso: -5 });
const kneeTop = P({ hip: [-9, -31], torso: -34, nl: [146, 215], fl: [146, 215], na: [36, -5, -1], fa: [32, -5, -1], nf: 200, ff: 200 });
const kneeLow = P({ ...kneeTop, hip: [-2, -15], torso: -11, nl: [169, 215], fl: [169, 215] });
const fours = P({ hip: [-30, -50], torso: -10, nl: [90, 180], fl: [90, 180], na: [24, -5, -1], fa: [19, -5, -1], nf: 180, ff: 180 });
const supine = P({ hip: [0, -12], torso: 180, head: 180, nl: [-90, 0], fl: [-90, 0], na: [-90, -90], fa: [-90, -90], nf: -80, ff: -80 });
const mfeet = (w: number, y = -5): Pick<Pose, 'nl' | 'fl'> => ({ nl: [w, y, 1], fl: [-w, y, -1] });
const jack = P({ hip: [0, -90], torso: -90, ...mfeet(9), na: [80, 86], fa: [100, 94] });
const press = P({ hip: [0, -90], torso: -90, ...mfeet(13), na: [35, -88], fa: [145, 268] });
const plankTuck: Limb = [-4, -13, 1];
const dip = P({ hip: [2, -48], torso: -97, head: -90, nl: [60, -5, 1], fl: [56, -5, 1], na: [-15, -44, -1], fa: [-19, -44, -1] });
const onAll = P({ ...fours, curve: 0 });
const kneel = P({ hip: [-8, -49], torso: -92, nl: [36, -5, 1], fl: [111, 180], na: [22, -52, -1], fa: [18, -52, -1], ff: 180 });

export const POSES: Record<string, Anim> = {
  squat: side([stand, P({ hip: [-22, -47], torso: -56, head: -68, nl: [2, -5, 1], fl: [-4, -5, 1], ...arms([12, -4]) })]),
  pushup: side([top, low]),
  kneepushup: side([kneeTop, kneeLow]),
  lunge: side([
    stand, P({ ...stand, hip: [-10, -82], fl: [-42, -20, 1], ff: 40 }),
    P({ hip: [-30, -50], torso: -88, nl: [2, -5, 1], fl: [-78, -12, 1], ...arms([100, 40]), ff: 56 }), P({ ...stand, hip: [-10, -82], fl: [-42, -20, 1], ff: 40 }),
  ], [0, 2]),
  bridge: side([
    P({ hip: [0, -12], torso: 180, head: 180, nl: [46, -5, 1], fl: [42, -5, 1], ...arms([6, 0]) }),
    P({ hip: [-3, -38], torso: 150, head: 180, nl: [46, -5, 1], fl: [42, -5, 1], ...arms([14, 0]) }),
  ]),
  jack: front([jack, P({ ...jack, hip: [0, -101], ...mfeet(22, -17), na: [8, -6], fa: [172, 186] }), P({ ...jack, hip: [0, -85], ...mfeet(36), na: [-62, -80], fa: [242, 260] }), P({ ...jack, hip: [0, -101], ...mfeet(22, -17), na: [8, -6], fa: [172, 186] })], [0, 2]),
  climber: side([
    P({ ...top, hip: [-1, -44], nl: plankTuck, nf: 64 }), P({ ...top, hip: [-1, -45], nl: [-42, -25, 1], nf: 60 }), top, P({ ...top, hip: [-1, -45], fl: [-44, -25, 1], ff: 60 }),
    P({ ...top, hip: [-1, -44], fl: plankTuck, ff: 64 }), P({ ...top, hip: [-1, -45], fl: [-44, -25, 1], ff: 60 }), top, P({ ...top, hip: [-1, -45], nl: [-42, -25, 1], nf: 60 }),
  ], [0, 4]),
  plank: side([
    P({ hip: [5, -26], torso: -10, nl: [-80, -10, 1], fl: [-83, -10, 1], na: [90, 2], fa: [92, 4], nf: 40, ff: 40 }),
    P({ hip: [5, -24], torso: -11, nl: [-80, -10, 1], fl: [-83, -10, 1], na: [90, 2], fa: [92, 4], nf: 40, ff: 40 }),
  ]),
  sideplank: side([
    P({ hip: [4, -30], torso: -13, nl: [-80, -8, 1], fl: [-83, -11, 1], na: [90, 6], fa: [-94, -92], nf: 20, ff: 20 }),
    P({ hip: [4, -26], torso: -15, nl: [-80, -8, 1], fl: [-83, -11, 1], na: [90, 6], fa: [-90, -90], nf: 20, ff: 20 }),
  ]),
  deadbug: side([supine, P({ ...supine, na: [-174, -176], fl: [-14, -8] }), supine, P({ ...supine, fa: [-174, -176], nl: [-14, -8] })], [0, 1]),
  birddog: side([fours, P({ ...fours, na: [-6, -8], fl: [182, 184] }), fours, P({ ...fours, fa: [-6, -8], nl: [182, 184] })], [0, 1]),
  superman: side([
    P({ hip: [0, -11], torso: 0, head: -10, nl: [179, 181], fl: [179, 181], ...arms([2, -2]), nf: 175, ff: 175 }),
    P({ hip: [0, -11], torso: -18, head: -30, curve: -4, nl: [193, 195], fl: [190, 192], ...arms([-14, -18]), nf: 190, ff: 190 }),
  ]),
  wallsit: side([
    P({ hip: [-22, -48], torso: -90, nl: [22, -5, 1], fl: [17, -5, 1], ...arms([74, 16]) }),
    P({ hip: [-22, -46], torso: -90, nl: [22, -5, 1], fl: [17, -5, 1], ...arms([76, 14]) }),
  ], [0, 1], 'wall'),
  calf: side([stand, P({ ...stand, hip: [4, -100], nl: [6, -15, 1], fl: [0, -15, 1], nf: 56, ff: 56 })]),
  highknees: side([
    P({ hip: [0, -91], torso: -88, nl: [22, -45, 1], fl: [-2, -6, 1], na: [125, 40], fa: [45, -50], nf: 20 }),
    P({ hip: [0, -95], torso: -88, nl: [8, -14, 1], fl: [-6, -14, 1], na: [90, 0], fa: [90, 0], nf: 30, ff: 30 }),
    P({ hip: [0, -91], torso: -88, nl: [-2, -6, 1], fl: [22, -45, 1], na: [45, -50], fa: [125, 40], ff: 20 }),
    P({ hip: [0, -95], torso: -88, nl: [8, -14, 1], fl: [-6, -14, 1], na: [90, 0], fa: [90, 0], nf: 30, ff: 30 }),
  ], [0, 2]),
  burpee: side([
    P({ ...stand, hip: [-10, -90], nl: [-7, -5, 1], fl: [-12, -5, 1] }),
    P({ hip: [-15, -43], torso: -22, nl: [-7, -5, 1], fl: [-12, -5, 1], na: [35, -5, -1], fa: [30, -5, -1] }),
    P({ hip: [-17, -41], torso: -21, nl: [-97, -10, 1], fl: [-100, -10, 1], na: [35, -5, -1], fa: [30, -5, -1], nf: 40, ff: 40 }),
    P({ hip: [-15, -43], torso: -22, nl: [-7, -5, 1], fl: [-12, -5, 1], na: [35, -5, -1], fa: [30, -5, -1] }),
  ], [0, 2]),
  dip: side([dip, P({ ...dip, hip: [1, -27] })], [0, 1], 'chair'),
  hinge: side([
    P({ ...stand, ...arms([66, -52]) }),
    P({ hip: [-19, -85], torso: -12, head: -16, nl: [2, -5, 1], fl: [-4, -5, 1], ...arms([120, 8]) }),
  ]),
  row: side([
    P({ hip: [-18, -79], torso: -24, head: -20, nl: [2, -5, 1], fl: [-6, -5, 1], na: [90, 88], fa: [90, 88] }),
    P({ hip: [-18, -79], torso: -24, head: -20, nl: [2, -5, 1], fl: [-6, -5, 1], na: [174, 82], fa: [170, 82] }),
  ]),
  press: front([press, P({ ...press, na: [-74, -96], fa: [254, 276] })]),
  curl: side([hang, P({ ...hang, na: [96, -58], fa: [96, -58] })]),
  rdl: side([
    P({ ...hang, na: [84, 88], fa: [84, 88] }),
    P({ hip: [-20, -83], torso: -14, head: -18, nl: [2, -5, 1], fl: [-4, -5, 1], ...arms([90, 90]) }),
  ]),
  catcow: side([P({ ...onAll, curve: 11, head: 38 }), P({ ...onAll, curve: -7, head: -44 })]),
  child: side([
    P({ hip: [-37, -25], torso: 6, head: 22, curve: 7, nl: [26, 180], fl: [26, 180], ...arms([22, 4]), nf: 180, ff: 180 }),
    P({ hip: [-37, -27], torso: 3, head: 20, curve: 9, nl: [28, 180], fl: [28, 180], ...arms([24, 4]), nf: 180, ff: 180 }),
  ]),
  fold: side([
    P({ ...stand, na: [90, 88], fa: [90, 88] }),
    P({ hip: [-7, -88], torso: 62, head: 86, curve: 7, nl: [2, -5, 1], fl: [-4, -5, 1], na: [13, -20, -1], fa: [9, -20, -1] }),
  ]),
  hipflexor: side([kneel, P({ ...kneel, hip: [3, -45], torso: -94, fl: [123, 180] })]),
  stepup: side([
    P({ hip: [-10, -90], torso: -86, nl: [-7, -5, 1], fl: [-13, -5, 1], ...arms([94, 80]) }),
    P({ hip: [-6, -87], torso: -76, nl: [24, -37, 1], fl: [-13, -5, 1], ...arms([100, 60]) }),
    P({ hip: [21, -122], torso: -88, nl: [25, -37, 1], fl: [18, -37, 1], ...arms([94, 80]) }),
    P({ hip: [-2, -100], torso: -80, nl: [24, -37, 1], fl: [-10, -24, 1], ...arms([100, 60]) }),
  ], [1, 2], 'step'),
};

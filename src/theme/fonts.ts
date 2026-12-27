const sans = 'system-ui, sans-serif'; const serif = 'Georgia, serif';
/** Every face is open licence (OFL), served from the planner itself, and downloaded only when it is used. */
export interface Head { id: string; name: string; stack: string; weight: number; tracking?: string; stretch?: string; /** tall poster faces are set in capitals */ caps?: boolean; /** nudge so every face looks the same size */ size: number; /** set the numbers in this face too; otherwise they stay in the text face */ figures?: boolean; load: () => Promise<unknown> }
export interface Body { id: string; name: string; note: string; stack: string; size: number; load: () => Promise<unknown> }

export const HEADS: Head[] = [
  { id: 'shoulders', name: 'Big Shoulders', stack: `'Big Shoulders Variable', 'Arial Narrow', ${sans}`, weight: 750, caps: true, size: 1.28, figures: true, load: () => import('@fontsource-variable/big-shoulders/index.css') },
  { id: 'schibsted', name: 'Schibsted Grotesk', stack: `'Schibsted Grotesk Variable', ${sans}`, weight: 700, tracking: '-0.03em', size: 0.98, figures: true, load: () => import('@fontsource-variable/schibsted-grotesk/index.css') },
  { id: 'newsreader', name: 'Newsreader', stack: `'Newsreader Variable', ${serif}`, weight: 550, tracking: '-0.025em', size: 1.1, load: () => import('@fontsource-variable/newsreader/index.css') },
  { id: 'goudy', name: 'Sorts Mill Goudy', stack: `'Sorts Mill Goudy', ${serif}`, weight: 400, tracking: '-0.01em', size: 1.14, load: () => import('@fontsource/sorts-mill-goudy/400.css') },
  { id: 'courgette', name: 'Courgette', stack: `'Courgette', cursive`, weight: 400, size: 1, load: () => import('@fontsource/courgette/400.css') },
  { id: 'sofia-condensed', name: 'Sofia Condensed', stack: `'Sofia Sans Extra Condensed Variable', 'Arial Narrow', ${sans}`, weight: 800, caps: true, size: 1.32, figures: true, load: () => import('@fontsource-variable/sofia-sans-extra-condensed/index.css') },
  { id: 'barlow-condensed', name: 'Barlow Condensed', stack: `'Barlow Condensed', ${sans}`, weight: 700, size: 1.18, figures: true, load: () => import('@fontsource/barlow-condensed/700.css') },
  { id: 'archivo-wide', name: 'Archivo Wide', stack: `'Archivo Variable', ${sans}`, weight: 700, stretch: '116%', tracking: '-0.03em', size: 0.9, figures: true, load: () => import('@fontsource-variable/archivo/wdth.css') },
  { id: 'bricolage', name: 'Bricolage', stack: `'Bricolage Grotesque Variable', ${sans}`, weight: 720, tracking: '-0.03em', size: 1, figures: true, load: () => import('@fontsource-variable/bricolage-grotesque/index.css') },
  { id: 'young-serif', name: 'Young Serif', stack: `'Young Serif', ${serif}`, weight: 400, tracking: '-0.015em', size: 0.96, load: () => import('@fontsource/young-serif/400.css') },
  { id: 'rokkitt', name: 'Rokkitt', stack: `'Rokkitt Variable', ${serif}`, weight: 700, size: 1.12, load: () => import('@fontsource-variable/rokkitt/index.css') },
  { id: 'rozha', name: 'Rozha One', stack: `'Rozha One', ${serif}`, weight: 400, size: 1.02, load: () => import('@fontsource/rozha-one/400.css') },
  { id: 'kalam', name: 'Kalam', stack: `'Kalam', cursive`, weight: 700, size: 1, load: () => import('@fontsource/kalam/700.css') },
];
/** Text is always a sans serif. */
export const BODIES: Body[] = [
  { id: 'schibsted', name: 'Schibsted Grotesk', note: 'the usual one', stack: `'Schibsted Grotesk Variable', ${sans}`, size: 1, load: () => import('@fontsource-variable/schibsted-grotesk/index.css') },
  { id: 'hanken', name: 'Hanken Grotesk', note: 'softer', stack: `'Hanken Grotesk Variable', ${sans}`, size: 1.02, load: () => import('@fontsource-variable/hanken-grotesk/index.css') },
  { id: 'barlow', name: 'Barlow', note: 'narrower', stack: `'Barlow', ${sans}`, size: 1.04, load: () => Promise.all([import('@fontsource/barlow/400.css'), import('@fontsource/barlow/600.css'), import('@fontsource/barlow/700.css')]) },
  { id: 'nunito', name: 'Nunito', note: 'rounder', stack: `'Nunito Variable', ${sans}`, size: 1.01, load: () => import('@fontsource-variable/nunito/index.css') },
  { id: 'atkinson', name: 'Atkinson Hyperlegible', note: 'for low vision', stack: `'Atkinson Hyperlegible Next', ${sans}`, size: 1.01, load: () => Promise.all([import('@fontsource/atkinson-hyperlegible-next/400.css'), import('@fontsource/atkinson-hyperlegible-next/600.css'), import('@fontsource/atkinson-hyperlegible-next/700.css')]) },
  { id: 'lexend', name: 'Lexend', note: 'easier for many dyslexic readers', stack: `'Lexend Variable', ${sans}`, size: 0.95, load: () => import('@fontsource-variable/lexend/index.css') },
  { id: 'mukta', name: 'Mukta', note: 'reads Hindi and Marathi', stack: `'Mukta', ${sans}`, size: 1.04, load: () => Promise.all([import('@fontsource/mukta/400.css'), import('@fontsource/mukta/600.css'), import('@fontsource/mukta/700.css')]) },
];
export const headOf = (id: string) => HEADS.find((f) => f.id === id) ?? HEADS[0];
export const bodyOf = (id: string) => BODIES.find((f) => f.id === id) ?? BODIES[0];
export const PAIRS: { id: string; name: string; note: string; head: string; body: string }[] = [
  { id: 'poster', name: 'Poster', note: 'Tall capitals', head: 'shoulders', body: 'schibsted' }, { id: 'sans', name: 'Sans serif', note: 'One clean face throughout', head: 'schibsted', body: 'schibsted' },
  { id: 'serif', name: 'Serif', note: 'Like a good newspaper', head: 'newsreader', body: 'schibsted' }, { id: 'oldstyle', name: 'Old style', note: 'A 1915 book face', head: 'goudy', body: 'hanken' }, { id: 'cursive', name: 'Cursive', note: 'A brush pen', head: 'courgette', body: 'hanken' },
];

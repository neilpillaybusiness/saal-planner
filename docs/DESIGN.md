# Design brief: quiet surfaces, one accent, one year

The owner's reference is a dark planner with rounded cards, tall condensed headings, rings and dials (frames in the `ref/` folder of the chat scratch directory). Three rounds of feedback shaped what is here: a flat printed look was rejected, and so were heavy glow, monospaced labels and boxes with a coloured left stripe.

**Type.** All text is one sans serif. Headings can be changed (five combinations plus a list in `src/theme/fonts.ts`). `.head.num` readouts use `--fig`, which falls back to the text face when the heading is a serif or a script. No third face, no spaced capitals.

**Colour.** The accent means *now* or *needs you*: today, the running step, overdue, the main button. Finished things use `--done`, a muted accent. Category colours (`.s1` to `.s8`) are for calendar events, money categories and map branches; `--b` is the bar version, `--tint` the soft one. Light mode is white cards on a neutral page with no tint and no glow. `--glow` and `--halo` are deliberately faint; do not add others.

**Shape.** Cards are flat with one hairline. A title is plain words in the text face, with no icon badge. Selected controls are inverted (`--ink` on `--on-ink`), not orange.

**Calendar.** Hairline sheets, not tiles. Plans are flat blocks and bars without borders or stripes. Holidays are quiet text. The month has one line saying what it is for.

**One year.** `YEAR` in `src/brand.ts`. `today()` never leaves it, date fields are limited to it, and typed dates resolve inside it. Before 1 January the planner rests on its first page with a countdown; after 31 December, on its last. Never print another year.

**Never.** Coloured side stripes, monospace, gradients as decoration, glow, spaced caps labels, icon badges above headings, poetic names for colours or fonts, emoji, em dashes or exclamation marks, guilt, streak threats, motivational filler.

**Movement.** It explains a change or answers a touch, in 120 to 260 ms, and never makes anybody wait. `src/ui/motion.ts` and `src/styles/motion*.css` hold nearly all of it: `swap` for changing a page or view, `useFlip` for lists, `useThumb` for the marker in tabs, `enter` and `exitCopy` for the rest. Only two moments are slower and rare: opening with the password, and finishing the day. Numbers, dates, grids, charts and anything being typed stay still. Everything stops when Movement is None or the device asks for less motion, so check `still()` before animating from code. `node tests/e2e-motion.mjs` runs with motion on.

**Layout and access.** `.page` is a size container; use `@container page`. Holds at 360px, full at 1440px, 44px touch targets, keyboard route for every drag. `node tests/a11y.mjs` stays clean.

# Code rules
- React 19 + TypeScript strict. No new dependencies. Icons from `@phosphor-icons/react`, weight bold in controls.
- Data only through `@/store/store`: `useAll useOne useLog useLogs useSettings`; `put patch del setLog setSettings`; wrap deletes and bulk changes in `act('Deleted Gym', () => …)` for an Undo toast. Never `confirm()`/`alert()`.
- Do not edit shared files (`store/`, `theme/`, `ui/`, `styles/`, `lib/date.ts`, `App.tsx`) without asking; say what is missing.
- CSS: one file per feature, class names prefixed. Reuse base.css classes first. Pure logic in `*.logic.ts` with tests in `tests/`.

## Type your day

- `src/features/day/understand.ts` only reads. `write.ts` only writes, from the Add button, as one undoable step. Keep them apart.
- Not sure is a good answer. A line left out costs a tap; an invented to-do or a wrong delete costs trust. Never turn "skipped", "is happening" or a remark into an action.
- A guess says so in the accent and offers the other reading beside it.
- The reader is scored on 408 sentences written by other models as twelve people (`tests/say`). The floors in `score.test.ts` only go up. New people score lower than those (the first blind tries were 68, 75 and 72 percent), so test changes on new people too: `node tests/personas-day.mjs`.

## Mind maps

- Three steps of importance, three shapes: the middle is lit, main branches are solid in their colour, everything further out is words on a coloured line. Do not put boxes round everything again.
- A map opens on the whole map. The list view is the same map, and is the quickest way in on a phone.
- Everything about one idea is in the details panel. The toolbar under the canvas holds only what is used every minute.
- An idea that became a to-do or a goal shares its tick. Lines between branches live on the centre idea, so undo covers them.

## The assistant

- It is optional. No screen, count or empty state may assume it is there, and nothing advertises it. The menu link and the Ask AI button on each page appear only once a key is connected.
- Ask AI belongs to the page it is on. `src/ai/pages.ts` says what it is shown there and `src/ai/edits.ts` lists every field it may change, with a check for each. A page with personal things asks before the first send. The cycle page has none. A new conversation starts on every page.
- Speech goes into the box first and is sent by the person. Changes are previews, and only `apply()` in `src/ai/ask.ts` writes, as one step that Undo takes back.
- The order never changes: questions, preview, the person presses Add. Only `confirm()` in `src/ai/session.ts` writes, and only a button calls it. Never add a tool that writes or deletes.
- `src/ai/guard.ts` treats the model as a stranger. A new kind of item needs a check there and a test before it can be proposed.
- A preview says "Not in your planner yet". A warning uses the accent, because it needs the person. Undo works like everywhere else.
- It looks like the rest of the planner: a speech bubble icon, plain text, no avatar, no sparkle, no gradient, no typing effect.
- After changing the prompt, the tools or the guard, run `node tests/personas.mjs`: three people with different tempers use it with real models, and code checks the rules.

# Design brief: quiet surfaces, one accent, one year

The owner's reference is a dark planner with rounded cards, tall condensed headings, rings and dials (frames in the `ref/` folder of the chat scratch directory). Three rounds of feedback shaped what is here: a flat printed look was rejected, and so were heavy glow, monospaced labels and boxes with a coloured left stripe.

**Type.** All text is one sans serif. Headings can be changed (five combinations plus a list in `src/theme/fonts.ts`). `.head.num` readouts use `--fig`, which falls back to the text face when the heading is a serif or a script. No third face, no spaced capitals.

**Colour.** The accent means *now* or *needs you*: today, the running step, overdue, the main button. Finished things use `--done`, a muted accent. Category colours (`.s1` to `.s8`) are for calendar events, money categories and map branches; `--b` is the bar version, `--tint` the soft one. Light mode is white cards on a neutral page with no tint and no glow. `--glow` and `--halo` are deliberately faint; do not add others.

**Shape.** Cards are flat with one hairline. A title is plain words in the text face, with no icon badge. Selected controls are inverted (`--ink` on `--on-ink`), not orange.

**Calendar.** Hairline sheets, not tiles. Plans are flat blocks and bars without borders or stripes. Holidays are quiet text. The month has one line saying what it is for.

**One year.** `YEAR` in `src/brand.ts`. `today()` never leaves it, date fields are limited to it, and typed dates resolve inside it. Before 1 January the planner rests on its first page with a countdown; after 31 December, on its last. Never print another year.

**Never.** Coloured side stripes, monospace, gradients as decoration, glow, spaced caps labels, icon badges above headings, poetic names for colours or fonts, emoji, em dashes or exclamation marks, guilt, streak threats, motivational filler.

**Layout and access.** `.page` is a size container; use `@container page`. Holds at 360px, full at 1440px, 44px touch targets, keyboard route for every drag. `node tests/a11y.mjs` stays clean.

# Code rules
- React 19 + TypeScript strict. No new dependencies. Icons from `@phosphor-icons/react`, weight bold in controls.
- Data only through `@/store/store`: `useAll useOne useLog useLogs useSettings`; `put patch del setLog setSettings`; wrap deletes and bulk changes in `act('Deleted Gym', () => …)` for an Undo toast. Never `confirm()`/`alert()`.
- Do not edit shared files (`store/`, `theme/`, `ui/`, `styles/`, `lib/date.ts`, `App.tsx`) without asking; say what is missing.
- CSS: one file per feature, class names prefixed. Reuse base.css classes first. Pure logic in `*.logic.ts` with tests in `tests/`.

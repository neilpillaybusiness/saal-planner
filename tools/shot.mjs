// Screenshots and checks real pages with the sample year loaded. Needs `npm run dev` on :5173.
//   node tools/shot.mjs body,money --w 390,1440 --theme pine --light --empty --tag mine --do "await page.click('text=Add')"
// Writes shots/<tag>-<route>-<w>.png and prints console errors, sideways overflow and small tap targets.
import { chromium } from 'playwright';
const [routes = 'today', ...rest] = process.argv.slice(2);
const opt = (k, d) => { const i = rest.indexOf('--' + k); return i < 0 ? d : rest[i + 1]?.startsWith('--') || rest[i + 1] === undefined ? true : rest[i + 1]; };
const base = opt('base', 'http://localhost:5173'); const tag = opt('tag', 'x'); const widths = String(opt('w', '390,1440')).split(',').map(Number);
const b = await chromium.launch();
await Promise.all(widths.map(async (w) => {
  const ctx = await b.newContext({ viewport: { width: w, height: w < 700 ? 844 : 900 }, hasTouch: w < 700, isMobile: w < 700, deviceScaleFactor: 1, reducedMotion: opt('motion', false) ? 'no-preference' : 'reduce' }); const page = await ctx.newPage(); const errs = [];
  page.on('console', (m) => m.type() === 'error' && !/50[02]/.test(m.text()) && errs.push(m.text().slice(0, 400))); page.on('pageerror', (e) => errs.push('PAGE ' + e.message.slice(0, 400)));
  await page.goto(base + '/#/welcome'); await page.waitForFunction(() => window.saal?.useStore.getState().ready);
  await page.evaluate(async ({ empty, theme, dark, set }) => { if (!empty) (await import('/src/data/sample.ts')).loadSample(); window.saal.setSettings({ onboarded: set.welcome ? undefined : 1, theme, mode: dark ? 'dark' : 'light', ...set }); }, { empty: !!opt('empty', false), theme: opt('theme', 'ember'), dark: !opt('light', false), set: JSON.parse(opt('set', '{}')) });
  for (const r of routes.split(',')) {
    if (r !== 'welcome') await page.evaluate((h) => { location.hash = '#/' + h; }, r); await page.waitForTimeout(500);
    const code = opt('do', ''); if (code) await new (Object.getPrototypeOf(async () => {}).constructor)('page', code)(page); await page.waitForTimeout(250);
    const f = `shots/${tag}-${r.replaceAll('/', '_')}-${w}.png`; await page.screenshot({ path: f, fullPage: !opt('fold', false) });
    const info = await page.evaluate((W) => ({ over: document.documentElement.scrollWidth - W, small: innerWidth < 700 ? [...document.querySelectorAll('main button, main a, main input, main select')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.height < 32 || r.width < 24) && !e.classList.contains('sticker'); }).slice(0, 6).map((e) => (e.getAttribute('aria-label') || e.textContent || e.tagName).trim().slice(0, 30) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height)) : [] }), w);
    console.log(f, info.over > 0 ? `OVERFLOW ${info.over}px` : 'ok', info.small.length ? 'small targets: ' + info.small.join(' | ') : '');
  }
  if (errs.length) console.log(w, 'CONSOLE', [...new Set(errs)].join('\n'));
}));
await b.close();

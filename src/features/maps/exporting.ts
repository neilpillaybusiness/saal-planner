import type { Bounds } from './layout';

export function download(name: string, blob: Blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
export const fileName = (title: string, ext: string) => `${title.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').toLowerCase() || 'map'}.${ext}`;

const dataUrl = (blob: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(blob); });

/** The @font-face rules for the faces in use, with the Latin files inlined so the picture looks right elsewhere. */
async function fontCss(families: string[]): Promise<string> {
  const out: string[] = [];
  for (const sheet of document.styleSheets) {
    let rules: CSSRuleList; try { rules = sheet.cssRules; } catch { continue; }
    for (const r of rules) {
      if (!(r instanceof CSSFontFaceRule)) continue;
      const family = r.style.getPropertyValue('font-family').replace(/["']/g, '');
      const range = r.style.getPropertyValue('unicode-range');
      if (!families.includes(family) || (range && !/U\+0{0,3}(0|20)-/i.test(range))) continue;
      const url = /url\(["']?([^"')]+)["']?\)/.exec(r.style.getPropertyValue('src'))?.[1]; if (!url) continue;
      const res = await fetch(new URL(url, sheet.href ?? location.href)); if (!res.ok) continue;
      const rest = ['font-weight', 'font-style', 'font-stretch'].map((p) => r.style.getPropertyValue(p) && `${p}:${r.style.getPropertyValue(p)};`).join('');
      out.push(`@font-face{font-family:'${family}';${rest}src:url(${await dataUrl(await res.blob())})}`);
    }
  }
  return out.join('');
}

/** A standalone SVG made from the painted map, with theme colours written out. */
export async function toSvg(world: SVGGElement, box: Bounds): Promise<string> {
  const copy = world.cloneNode(true) as SVGGElement;
  copy.removeAttribute('transform'); copy.querySelectorAll('[data-ui]').forEach((e) => e.remove());
  copy.querySelectorAll('[tabindex],[role]').forEach((e) => [...e.attributes].filter((a) => /^(tabindex|role|aria-|data-)/.test(a.name)).forEach((a) => e.removeAttribute(a.name)));
  const css = getComputedStyle(document.documentElement);
  const body = new XMLSerializer().serializeToString(copy).replace(/var\((--[\w-]+)\)/g, (_, v) => css.getPropertyValue(v).trim().replace(/"/g, "'"));
  const families = ['--head', '--body'].map((v) => css.getPropertyValue(v).split(',')[0].replace(/["']/g, '').trim());
  const fonts = await fontCss(families).catch((e) => { console.error('Fonts left out of the export', e); return ''; });
  const { x, y, w, h } = box;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.ceil(w)}" height="${Math.ceil(h)}" viewBox="${x} ${y} ${w} ${h}"><style>${fonts}</style><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${css.getPropertyValue('--stock').trim()}"/>${body}</svg>`;
}

export async function toPng(svg: string, box: Bounds): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  try {
    const img = new Image(); img.src = url; await img.decode();
    // Twice the size for sharp print, held under the canvas limits of phones.
    const k = Math.min(2, 4096 / Math.max(box.w, box.h));
    const c = document.createElement('canvas'); c.width = Math.ceil(box.w * k); c.height = Math.ceil(box.h * k);
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('This browser could not make the image'))), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}

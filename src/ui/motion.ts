import { useLayoutEffect, useRef, type DependencyList, type RefObject } from 'react';
import { flushSync } from 'react-dom';

const root = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
export const still = () => root.dataset.motion === 'calm' || reduced.matches;
const curve = (name: string) => getComputedStyle(root).getPropertyValue(name).trim() || 'cubic-bezier(.2,.8,.2,1)';

type Kind = 'page' | 'next' | 'back' | 'fade';
type SwapOptions = { kind?: Kind; instant?: boolean };
let active: { skip: () => void } | undefined;

/** A skipped VT still calls its update callback. Commit each update at most once, in order. */
export function swap(update: () => void, opts: SwapOptions = {}) {
  active?.skip();
  if (opts.instant || still() || document.hidden || typeof document.startViewTransition !== 'function') { update(); return; }
  let committed = false;
  const commit = () => { if (!committed) { committed = true; flushSync(update); } };
  root.dataset.vt = opts.kind ?? 'fade';
  try {
    const vt = document.startViewTransition(async () => { commit(); });
    const clear = () => { if (active === handle) { active = undefined; delete root.dataset.vt; } };
    const handle = { skip: () => { vt.skipTransition(); clear(); commit(); } };
    active = handle;
    void vt.ready.catch(() => {});
    void vt.finished.then(clear, clear);
  } catch (error) {
    delete root.dataset.vt;
    if (committed) throw error;
    update();
  }
}

const running = new Map<Element, () => void>();
type Frames = Keyframe[] | PropertyIndexedKeyframes;

function play(el: Element, frames: Frames, ms: number, easing: string, done?: () => void) {
  running.get(el)?.();
  if (still() || !el.animate || ms <= 0) { done?.(); return; }
  let a: Animation;
  try { a = el.animate(frames, { duration: ms, easing: curve(easing), fill: done ? 'both' : 'none' }); }
  catch { done?.(); return; }
  let timer: number | undefined;
  const stop = () => {
    if (running.get(el) !== stop) return;
    running.delete(el); window.clearTimeout(timer);
    a.onfinish = a.oncancel = null;
    a.cancel(); done?.();
  };
  running.set(el, stop);
  a.onfinish = a.oncancel = stop;
  // A background document need not advance its animation timeline.
  if (done) timer = window.setTimeout(stop, ms + 32);
  return a;
}

export function enter(el: Element, keyframes: Frames, ms: number, easing = '--out') {
  return play(el, keyframes, ms, easing);
}

/** Let the initial CSS transition acquire its duration before switching
 * subsequent targets to the shorter movement transition. No frame delay. */
export function fillRef(el: SVGElement | null) {
  if (!el || el.hasAttribute('data-retarget')) return;
  if (!still()) el.getBoundingClientRect();
  el.dataset.retarget = '';
}

function preferenceChanged() {
  if (!still()) return;
  active?.skip();
  for (const stop of [...running.values()]) stop();
}
reduced.addEventListener('change', preferenceChanged);
new MutationObserver(preferenceChanged).observe(root, { attributes: true, attributeFilter: ['data-motion'] });

type Box = { left: number; top: number; width: number; height: number };

function ghost(el: HTMLElement) {
  el.dataset.ghost = '';
  el.inert = true;
  el.setAttribute('aria-hidden', 'true');
  el.style.pointerEvents = 'none';
  return el;
}

/** Copies must not supply form values, accessible names, ids or a second searchable label. */
function visual(el: HTMLElement) {
  for (const node of [el, ...el.querySelectorAll('*')]) {
    for (const attr of ['id', 'name', 'form', 'for', 'autofocus', 'data-flip', 'aria-live', 'popover']) node.removeAttribute(attr);
    if (node instanceof HTMLDialogElement) node.removeAttribute('open');
  }
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) {
    const text = walker.currentNode as Text;
    if (text.data && text.parentElement instanceof HTMLElement && !text.parentElement.closest('textarea, option, style, script')) texts.push(text);
  }
  for (const text of texts) {
    const span = document.createElement('span');
    span.dataset.motionText = text.data;
    text.replaceWith(span);
  }
  return el;
}

function copyAt(el: HTMLElement, box: Box, frames: Frames, ms: number, easing = '--out') {
  if (still() || !el.animate || !box.width || !box.height) return;
  const sheet = el instanceof HTMLDialogElement;
  // A list item keeps its looks only inside its own kind of list.
  const list = !sheet && el.parentElement?.matches('ul, ol') ? el.parentElement.cloneNode(false) as HTMLElement : null;
  if (list) { list.append(el.cloneNode(true)); list.style.padding = '0'; list.style.display = 'block'; }
  const copy = ghost(list ?? (sheet ? document.createElement('div') : el.cloneNode(true) as HTMLElement));
  if (sheet) {
    // Never put another open dialog in the document, even for one frame.
    copy.className = el.className;
    const inside = el.querySelector(':scope > .sheet-in');
    if (inside) copy.append(inside.cloneNode(true));
    copy.style.borderRadius = getComputedStyle(el).borderRadius;
    copy.style.overflow = 'auto';
    const shade = ghost(document.createElement('div'));
    shade.className = 'motion-shade';
    document.body.append(shade);
    const opacity = getComputedStyle(el, '::backdrop').opacity || '1';
    play(shade, [{ opacity }, { opacity: 0 }], ms, '--out', () => shade.remove());
  }
  visual(copy);
  Object.assign(copy.style, {
    position: 'fixed', inset: 'auto', left: `${box.left}px`, top: `${box.top}px`,
    width: `${box.width}px`, height: `${box.height}px`, minWidth: '0', minHeight: '0',
    maxWidth: 'none', maxHeight: 'none', margin: '0', transform: 'none', translate: 'none',
    zIndex: '2147483647', pointerEvents: 'none',
  });
  const dialog = !sheet && el.closest('dialog[open]');
  (dialog || document.body).append(copy);
  copy.scrollTop = el.scrollTop; copy.scrollLeft = el.scrollLeft;
  return play(copy, frames, ms, easing, () => copy.remove());
}

export function exitCopy(el: HTMLElement, keyframes: Frames, ms: number) {
  if (still()) return;
  return copyAt(el, el.getBoundingClientRect(), keyframes, ms);
}

/** React 19 calls a ref cleanup before removing its node. Ignore the StrictMode probe. */
export function exitRef<T extends HTMLElement>(frames: Frames, ms: number) {
  return (el: T | null) => {
    if (!el) return;
    let mounted = false;
    queueMicrotask(() => { mounted = true; });
    return () => { if (mounted && el.isConnected) exitCopy(el, frames, ms); };
  };
}

type Row = Box & { el: HTMLElement; animation?: Animation; understood?: boolean };
type List = {
  el: HTMLElement;
  rows: Map<string, Row>;
  left: number;
  top: number;
  scope?: string;
};
type FlipOptions = {
  /** Interpretations fade without the normal item entrance translation. */
  interpretations?: boolean;
  /** A different day is a different list, not a batch of additions. */
  scope?: string;
};

function leaveRow(row: Row, left: number, top: number, interpretations: boolean) {
  row.animation?.cancel();
  copyAt(row.el, { ...row, left: left + row.left, top: top + row.top }, interpretations
    ? [{ opacity: 1 }, { opacity: 0 }]
    : [{ opacity: 1, translate: '0 0' }, { opacity: 0, translate: '0 -6px' }],
  interpretations ? 120 : 150, '--m-exit');
}

function offset(row: Row | undefined) {
  if (!row?.animation || row.animation.playState !== 'running') return [0, 0];
  const parts = getComputedStyle(row.el).translate.split(' ');
  return [parseFloat(parts[0]) || 0, parseFloat(parts[1]) || 0];
}

/** Positions live in the list's scroll coordinates, not in the previous viewport. */
export function useFlip(ref: RefObject<HTMLElement | null>, deps?: DependencyList, options: FlipOptions = {}) {
  const last = useRef<List | null>(null);
  const interpretations = !!options.interpretations;
  const scope = options.scope;
  useLayoutEffect(() => {
    const el = ref.current;
    const previous = last.current;
    if (!el) {
      last.current = null;
      // The last interpretation can remove the conditional <ul> itself.
      // This effect does not run on unmount of the owning page.
      if (interpretations && previous && previous.scope === scope && !still() && previous.rows.size <= 40) {
        for (const row of previous.rows.values()) {
          leaveRow(row, previous.left - window.scrollX, previous.top - window.scrollY, true);
        }
      }
      return;
    }
    const before = previous?.el === el && previous.scope === scope ? previous.rows : undefined;
    if (!before && previous) {
      for (const row of previous.rows.values()) row.animation?.cancel();
    }
    const rows = new Map<string, Row>();
    const bounds = el.getBoundingClientRect();
    const left = bounds.left - el.scrollLeft; const top = bounds.top - el.scrollTop;
    const moves: { row: Row; x: number; y: number }[] = [];
    const added: Row[] = []; const removed: Row[] = [];
    const oldOrder = interpretations && before ? [...before.keys()] : [];
    let orderChanged = false;
    for (const child of el.children) {
      if (!(child instanceof HTMLElement) || child.dataset.flip === undefined || child.hasAttribute('data-ghost')) continue;
      const key = child.dataset.flip; const old = before?.get(key);
      if (interpretations && oldOrder[rows.size] !== key) orderChanged = true;
      const r = child.getBoundingClientRect();
      const [tx, ty] = old?.el === child ? offset(old) : [0, 0];
      const row: Row = { el: child, left: r.left - left - tx, top: r.top - top - ty, width: r.width, height: r.height };
      if (interpretations) row.understood = !!old?.understood || child.hasAttribute('data-understood');
      rows.set(key, row);
      if (interpretations && row.understood && !old?.understood) added.push(row);
      if (!before) continue;
      if (!old) {
        if (!interpretations) added.push(row);
        continue;
      }
      const x = old.left - row.left; const y = old.top - row.top;
      if (Math.abs(x) > 0.5 || Math.abs(y) > 0.5) moves.push({ row, x: x + tx, y: y + ty });
      else if (old.el === child) row.animation = old.animation;
    }
    last.current = { el, rows, left: left + window.scrollX, top: top + window.scrollY, scope };
    if (!before && !interpretations) return;
    if (before) for (const [key, row] of before) if (!rows.has(key)) removed.push(row);
    // Wrapping, changing a label or choosing another reading is an edit,
    // not a list reorder. Keep all of that feedback synchronous.
    if (interpretations && !orderChanged && !removed.length) moves.length = 0;
    if (still() || moves.length + added.length + removed.length > 40) {
      for (const row of before?.values() ?? []) row.animation?.cancel();
      return;
    }
    for (const row of removed) leaveRow(row, left, top, interpretations);
    for (const { row, x, y } of moves) {
      if (added.includes(row)) continue;
      row.animation = enter(row.el, [{ translate: `${x}px ${y}px` }, { translate: '0 0' }], 220, '--m-in-out');
    }
    for (const row of added) {
      row.animation = interpretations
        ? enter(row.el, [{ opacity: 0 }, { opacity: 1 }], 150)
        : enter(row.el, [{ opacity: 0, translate: '0 6px' }, { opacity: 1, translate: '0 0' }], 180);
    }
  }, deps);
  useLayoutEffect(() => () => {
    for (const row of last.current?.rows.values() ?? []) row.animation?.cancel();
    last.current = null;
  }, []);
}

const selection = '[aria-pressed="true"],[aria-current="page"],[aria-checked="true"]';
const items = ':scope > button, :scope > a, :scope > .pill-more > button';

/** At rest the real button paints the thumb. During travel clip a second, inverted
 * rendering of the labels with the ink, so no label ever crosses the wrong colour. */
function slide(host: HTMLElement, from: HTMLElement, to: HTMLElement) {
  const controls = [...host.querySelectorAll<HTMLElement>(items)].filter((el) => el.getClientRects().length);
  if (!controls.includes(from) || !controls.includes(to) || !CSS.supports('clip-path', 'inset(0 round 1px)')) return;
  const outer = host.getBoundingClientRect();
  const x = outer.left + host.clientLeft - host.scrollLeft;
  const y = outer.top + host.clientTop - host.scrollTop;
  const boxes = controls.map((el) => {
    const r = el.getBoundingClientRect();
    return { el, left: r.left - x, top: r.top - y, width: r.width, height: r.height };
  });
  const width = Math.max(...boxes.map((b) => b.left + b.width));
  const height = Math.max(...boxes.map((b) => b.top + b.height));
  if (!width || !height) return;
  const layer = document.createElement('span');
  layer.dataset.thumb = ''; layer.inert = true; layer.setAttribute('aria-hidden', 'true');
  Object.assign(layer.style, { width: `${width}px`, height: `${height}px` });
  for (const b of boxes) {
    const face = document.createElement('span'); const style = getComputedStyle(b.el);
    face.dataset.thumbFace = '';
    Object.assign(face.style, {
      left: `${b.left}px`, top: `${b.top}px`, width: `${b.width}px`, height: `${b.height}px`,
      fontSize: style.fontSize, fontWeight: style.fontWeight, lineHeight: style.lineHeight,
      fontFamily: style.fontFamily, letterSpacing: style.letterSpacing, gap: style.gap,
      padding: style.padding, display: style.display, whiteSpace: style.whiteSpace,
    });
    for (const node of b.el.childNodes) face.append(node.cloneNode(true));
    layer.append(visual(face));
  }
  const clip = (el: HTMLElement) => {
    const b = boxes.find((box) => box.el === el)!;
    return `inset(${b.top}px ${width - b.left - b.width}px ${height - b.top - b.height}px ${b.left}px round ${getComputedStyle(el).borderTopLeftRadius})`;
  };
  const first = clip(from); const final = clip(to);
  layer.style.clipPath = first;
  host.append(layer); host.dataset.sliding = '';
  const reset = () => running.get(layer)?.();
  const resize = new ResizeObserver(() => {
    const r = host.getBoundingClientRect();
    if (r.width !== outer.width || r.height !== outer.height || boxes.some((b) => {
      const next = b.el.getBoundingClientRect();
      return Math.abs(next.width - b.width) > 0.5 || Math.abs(next.height - b.height) > 0.5 ||
        Math.abs(next.left - r.left - host.clientLeft + host.scrollLeft - b.left) > 0.5 ||
        Math.abs(next.top - r.top - host.clientTop + host.scrollTop - b.top) > 0.5;
    })) reset();
  });
  resize.observe(host);
  for (const el of controls) resize.observe(el);
  document.fonts.addEventListener('loadingdone', reset);
  window.addEventListener('resize', reset);
  play(layer, [{ clipPath: first }, { clipPath: final }], 180, '--m-in-out', () => {
    resize.disconnect(); document.fonts.removeEventListener('loadingdone', reset);
    window.removeEventListener('resize', reset);
    layer.remove(); delete host.dataset.sliding;
  });
  return reset;
}

export function useThumb(containerRef: RefObject<HTMLElement | null>) {
  const previous = useRef<{ host: HTMLElement; selected: HTMLElement | undefined } | null>(null);
  const stop = useRef<(() => void) | undefined>(undefined);
  useLayoutEffect(() => {
    const host = containerRef.current;
    if (!host) { stop.current?.(); previous.current = null; return; }
    const selected = [...host.querySelectorAll<HTMLElement>(items)].find((el) => el.matches(selection));
    const old = previous.current;
    previous.current = { host, selected };
    if (old?.host === host && old.selected === selected) return;
    stop.current?.(); stop.current = undefined;
    // First paint, reflow and font changes use the actual control's own box.
    if (!still() && old?.host === host && old.selected && selected && host.contains(old.selected)) {
      stop.current = slide(host, old.selected, selected);
    }
  });
  useLayoutEffect(() => () => { stop.current?.(); previous.current = null; }, []);
}

const visited = new Set<string>();
export function settleCards(page: string) {
  if (visited.has(page)) return;
  visited.add(page);
  const key = `saal-motion-page:${page}`;
  try {
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
  } catch { /* The in-memory visit still counts when storage is unavailable. */ }
  if (still()) return;
  const main = document.getElementById('main') ?? document.getElementById('root');
  if (!main) return;
  const cards = [...main.querySelectorAll<HTMLElement>('.block')].filter((card) => !card.parentElement?.closest('.block') && !card.closest('[data-ghost]'));
  for (const card of cards) card.dataset.settle = '';
  window.setTimeout(() => { for (const card of cards) delete card.dataset.settle; }, 220);
}

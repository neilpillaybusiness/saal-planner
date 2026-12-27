/** Pure placement maths for the month and time grids. */
import { add, diff, type ISO } from '@/lib/date';

export interface Spanned { date: ISO; end: ISO; /** used only to order ties */ at?: number }
export interface Seg<T> { item: T; col: number; span: number; lane: number; /** carries on before or after this row */ contL: boolean; contR: boolean }

/** Lays items over a row of `n` days starting at `from`. Longer things take the top lanes. */
export function rowSegs<T extends Spanned>(items: T[], from: ISO, n: number): Seg<T>[] {
  const to = add(from, n - 1);
  const cut = items.filter((i) => i.date <= to && i.end >= from).map((item) => {
    const col = Math.max(0, diff(item.date, from)); const last = Math.min(n - 1, diff(item.end, from));
    return { item, col, span: last - col + 1, lane: 0, contL: item.date < from, contR: item.end > to };
  });
  cut.sort((a, b) => Number(b.item.end > b.item.date) - Number(a.item.end > a.item.date) || a.col - b.col || b.span - a.span || (a.item.at ?? -1) - (b.item.at ?? -1));
  const used: boolean[][] = [];
  return cut.map((s) => {
    let lane = 0;
    while (used[lane]?.slice(s.col, s.col + s.span).some(Boolean)) lane++;
    used[lane] ??= new Array<boolean>(n).fill(false); used[lane].fill(true, s.col, s.col + s.span);
    return { ...s, lane };
  });
}

/** Trims to `max` lanes; a day that overflows gives its last lane to a "+N more" button. */
export function fitLanes<T>(segs: Seg<T>[], n: number, max: number): { shown: Seg<T>[]; more: number[] } {
  const covers = (s: Seg<T>, d: number) => d >= s.col && d < s.col + s.span;
  const over = Array.from({ length: n }, (_, d) => segs.some((s) => s.lane >= max && covers(s, d)));
  const shown = segs.filter((s) => s.lane < max - 1 || (s.lane === max - 1 && !over.some((o, d) => o && covers(s, d))));
  const more = Array.from({ length: n }, (_, d) => segs.filter((s) => covers(s, d)).length - shown.filter((s) => covers(s, d)).length);
  return { shown, more };
}

/** Side-by-side columns for overlapping timed blocks. Returns, for each input, its column and how many columns its cluster has. */
export function columns(blocks: { start: number; end: number }[], minLen = 30): { col: number; cols: number }[] {
  const out = blocks.map(() => ({ col: 0, cols: 1 }));
  const order = blocks.map((_, i) => i).sort((a, b) => blocks[a].start - blocks[b].start || blocks[b].end - blocks[a].end);
  let cluster: number[] = []; let ends: number[] = []; let reach = -1;
  const close = () => { for (const i of cluster) out[i].cols = ends.length; cluster = []; ends = []; };
  for (const i of order) {
    const start = blocks[i].start; const end = Math.max(blocks[i].end, start + minLen);
    if (start >= reach) close();
    let col = ends.findIndex((e) => e <= start); if (col < 0) col = ends.length;
    ends[col] = end; out[i].col = col; cluster.push(i); reach = Math.max(reach, end);
  }
  close();
  return out;
}

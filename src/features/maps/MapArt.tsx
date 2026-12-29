import { arc, branch, lined } from './draw';
import type { MapLink } from '@/store/schema';
import type { Placed } from './layout';
import { PLACEHOLDER, room, textStyle, typeFor } from './measure';

export type Spot = { x: number; y: number };

export function Branches({ nodes, dim }: { nodes: Placed[]; dim?: Set<string> }) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  // Deepest first, so thick limbs sit on top of thin ones where they join.
  return <g aria-hidden>{[...nodes].reverse().map((n) => n.parent && byId.has(n.parent) && <path key={n.id} d={branch(byId.get(n.parent)!, n)} style={{ fill: `var(--s${n.slot})` }} fillOpacity={dim && !dim.has(n.id) ? 0.18 : n.depth > 1 ? 0.8 : 0.95} />)}</g>;
}
/** Dashed lines between ideas on different branches, with a word or two on them. */
export function Links({ nodes, links }: { nodes: Placed[]; links: MapLink[] }) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  return <g>{links.map((l) => { const a = byId.get(l.a); const b = byId.get(l.b); if (!a || !b) return null; const p = arc(a, b); const w = (l.text?.length ?? 0) * 6.6 + 16;
    return <g key={l.id} aria-hidden><path d={p.d} fill="none" style={{ stroke: 'var(--ink)' }} strokeOpacity={0.6} strokeWidth={1.6} strokeDasharray="5 5" strokeLinecap="round" />{l.text && <><rect x={p.x - w / 2} y={p.y - 11} width={w} height={22} rx={11} style={{ fill: 'var(--card)', stroke: 'var(--edge)' }} /><text x={p.x} y={p.y + 4} textAnchor="middle" style={{ ...textStyle(2), fontSize: 12, fill: 'var(--ink)' }}>{l.text}</text></>}</g>; })}</g>;
}
const MARK = { note: 'M-5 -4H5M-5 0H5M-5 4H1', url: 'M-1.5 1.5L1.5 -1.5M-0.5 -3.5L1.2 -5.2A2.9 2.9 0 0 1 5.2 -1.2L3.5 0.5M0.5 3.5L-1.2 5.2A2.9 2.9 0 0 1 -5.2 1.2L-3.5 -0.5' };

/** One idea, drawn around its own centre: the middle lit, main branches solid in their colour, everything further out as words on a line.
 *  Paint is set on the shapes themselves so that exported pictures keep it. */
export function Label({ n, dim }: { n: Placed; dim?: boolean }) {
  const t = typeFor(n.depth); const { w, h } = n; const { left, right, marks, sum } = room(n.node); const box = n.depth < 2; const colour = `var(--s${n.slot})`; const ink = n.depth === 0 ? 'var(--on-fill)' : n.depth === 1 ? `var(--on-s${n.slot})` : 'var(--ink)'; const back = n.depth === 0 ? 'var(--fill)' : colour;
  const pill = { x: -w / 2, y: -h / 2, width: w, height: h, rx: n.depth ? Math.min(h / 2, 16) : Math.min(h / 2, 26) }; const tick = !!(n.node.done || n.node.task || n.node.goal); let x = -w / 2 + t.padX; const tickAt = x + 7; if (tick) x += 22; const iconAt = x + 10; let r = w / 2 - t.padX + 3;
  return (
    <g opacity={dim ? 0.28 : 1}>
      {n.depth === 0 ? <rect {...pill} className="maps-core-pill" style={{ fill: 'var(--fill)' }} /> : box ? <rect {...pill} className="maps-pill" style={{ fill: colour, stroke: colour }} />
        : <><rect {...pill} rx={9} className="maps-leaf" style={{ fill: 'var(--card)' }} fillOpacity={0.001} />{lined(n) && <path d={`M${-w / 2} ${h / 2 - 1}H${w / 2}`} style={{ stroke: colour }} strokeWidth={2} strokeOpacity={0.8} strokeLinecap="round" />}</>}
      {tick && <g transform={`translate(${tickAt},0)`}><circle r={7} style={{ fill: n.node.done ? (box ? ink : colour) : 'none', stroke: box ? ink : colour }} strokeWidth={1.6} />{n.node.done && <path d="M-3.5 0.2L-1 2.7L3.6 -2.4" fill="none" strokeWidth={1.8} style={{ stroke: box ? back : 'var(--card)' }} />}</g>}
      {n.node.icon && <text x={iconAt} y={6} textAnchor="middle" style={{ fontSize: 17 }}>{n.node.icon}</text>}
      <text textAnchor="middle" style={{ ...textStyle(n.depth), fill: ink, textDecoration: n.node.done ? 'line-through' : undefined, opacity: n.node.text ? (n.node.done ? 0.7 : 1) : 0.65 }}>
        {n.lines.map((l, i) => <tspan key={i} x={(left - right) / 2} y={(i - (n.lines.length - 1) / 2) * t.line + t.size * 0.34}>{n.node.text ? l : PLACEHOLDER}</tspan>)}
      </text>
      {sum && (() => { const at = r - sum.length * 3.25; r -= 12 + sum.length * 6.5; return <text x={at} y={4} textAnchor="middle" style={{ ...textStyle(2), fontSize: 11.5, fill: ink, opacity: 0.8 }}>{sum}</text>; })()}
      {marks.map((m) => { const at = r - 7; r -= 19; return <path key={m} transform={`translate(${at},0)`} d={MARK[m]} fill="none" style={{ stroke: ink }} strokeOpacity={0.75} strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" />; })}
    </g>
  );
}

/** A still picture of a whole map. */
export function MapArt({ nodes, box, label, links = [] }: { nodes: Placed[]; box: { x: number; y: number; w: number; h: number }; label: string; links?: MapLink[] }) {
  return (
    <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} {...(label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': true })} preserveAspectRatio="xMidYMid meet">
      <Branches nodes={nodes} /><Links nodes={nodes} links={links} />
      {nodes.map((n) => <g key={n.id} transform={`translate(${n.x},${n.y})`}><Label n={n} /></g>)}
    </svg>
  );
}

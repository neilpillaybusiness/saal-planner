import { branch } from './draw';
import type { Placed } from './layout';
import { DONE_W, PLACEHOLDER, textStyle, typeFor } from './measure';

export type Spot = { x: number; y: number };

export function Branches({ nodes }: { nodes: Placed[] }) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  // Deepest first, so thick limbs sit on top of thin ones where they join.
  return <g aria-hidden>{[...nodes].reverse().map((n) => n.parent && <path key={n.id} d={branch(byId.get(n.parent)!, n)} style={{ fill: `var(--s${n.slot})` }} fillOpacity={n.depth > 1 ? 0.7 : 0.95} />)}</g>;
}

/** One label, drawn around its own centre: a lit pill for the middle, dark pills with a coloured edge elsewhere.
 *  Paint is set on the shapes themselves so that exported pictures keep it. */
export function Label({ n }: { n: Placed }) {
  const t = typeFor(n.depth); const { w, h } = n; const done = !!n.node.done;
  const colour = `var(--s${n.slot})`;
  const shift = done ? DONE_W / 2 : 0;
  const pill = { x: -w / 2, y: -h / 2, width: w, height: h, rx: Math.min(h / 2, 22) };
  return (
    <>
      {n.depth === 0
        ? <rect {...pill} className="maps-core-pill" style={{ fill: 'var(--fill)' }} />
        : <>
          {/* The solid base hides the branch behind; the tint and edge carry the colour. */}
          <rect {...pill} style={{ fill: 'var(--card)' }} />
          <rect {...pill} className="maps-pill" style={{ fill: colour, stroke: colour }} fillOpacity={n.depth === 1 ? 0.22 : 0.07} strokeOpacity={n.depth === 1 ? 0.95 : 0.55} strokeWidth={1.25} />
        </>}
      <text textAnchor="middle" style={{ ...textStyle(n.depth), fill: n.depth === 0 ? 'var(--on-fill)' : 'var(--ink)', textDecoration: done ? 'line-through' : undefined, opacity: n.node.text ? 1 : 0.65 }}>
        {n.lines.map((l, i) => <tspan key={i} x={shift} y={(i - (n.lines.length - 1) / 2) * t.line + t.size * 0.34}>{n.node.text ? l : PLACEHOLDER}</tspan>)}
      </text>
      {done && <g transform={`translate(${-w / 2 + t.padX + 5},0)`}><circle r={7} style={{ fill: n.depth === 0 ? 'var(--on-fill)' : colour }} />
        <path d="M-3.5 0.2L-1 2.7L3.6 -2.4" fill="none" strokeWidth={1.8} style={{ stroke: n.depth === 0 ? 'var(--fill)' : 'var(--card)' }} /></g>}
    </>
  );
}

/** A still picture of a whole map. */
export function MapArt({ nodes, box, label }: { nodes: Placed[]; box: { x: number; y: number; w: number; h: number }; label: string }) {
  return (
    <svg viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
      <Branches nodes={nodes} />
      {nodes.map((n) => <g key={n.id} transform={`translate(${n.x},${n.y})`}><Label n={n} /></g>)}
    </svg>
  );
}

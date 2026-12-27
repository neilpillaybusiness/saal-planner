import { PlusIcon } from '@phosphor-icons/react';
import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import type { MapNode, Slot } from '@/store/schema';
import { ring, satellites } from './bubbles.logic';

const branches = (n: number) => (n ? `${n} ${n === 1 ? 'branch' : 'branches'}` : 'No branches');

/** The first look at a map: its centre, with the first-level branches around it. */
export function Bubbles({ root, onOpen, onAdd }: { root: MapNode; onOpen: (id: string) => void; onAdd: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 1, h: 1 });
  useLayoutEffect(() => {
    const el = box.current!; const o = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    o.observe(el); return () => o.disconnect();
  }, []);
  const stretch = (a: number, b: number) => Math.min(1.3, Math.max(1, a / b));
  const g = ring(root.kids.length, stretch(size.w, size.h), stretch(size.h, size.w));
  const width = Math.min(size.w, (size.h * g.w) / g.h, 860);
  const pc = (x: number, y: number, r: number): CSSProperties => ({ left: `${(x / g.w) * 100}%`, top: `${(y / g.h) * 100}%`, width: `${((2 * r) / g.w) * 100}%` });
  const slot = (k: MapNode, i: number) => k.slot ?? (((i % 8) + 1) as Slot);
  return (
    <div className="maps-bubbles">
      <div className="maps-room" ref={box}>
        <div className="maps-stage" style={{ width, height: (width * g.h) / g.w }}>
          <svg viewBox={`0 0 ${g.w} ${g.h}`} aria-hidden>
            {g.bubbles.map((b, i) => {
              const k = root.kids[i]; const dx = b.x - g.centre.x; const dy = b.y - g.centre.y; const len = Math.hypot(dx, dy);
              const a = (g.core + 2.5) / len; const z = 1 - (g.r + 1.5) / len;
              const at = (t: number) => ({ x: g.centre.x + dx * t, y: g.centre.y + dy * t });
              const dots = Math.max(1, Math.floor(((z - a) * len) / 2.6));
              return (
                <g key={k.id} className={`s${slot(k, i)}`}>
                  <line x1={at(a).x} y1={at(a).y} x2={at(z).x} y2={at(z).y} />
                  {Array.from({ length: dots }, (_, j) => { const p = at(a + ((z - a) * (j + 0.5)) / dots); return <circle key={j} cx={p.x} cy={p.y} r={0.45} />; })}
                  {satellites(b, g.r, k.kids.length).map((p, j) => <circle key={j} className="maps-satellite" cx={p.x} cy={p.y} r={1.1} />)}
                </g>
              );
            })}
          </svg>
          <button type="button" className="maps-core" style={pc(g.centre.x, g.centre.y, g.core)} aria-label={`${root.text || 'Unnamed map'}, ${branches(root.kids.length)}. Open the map`} onClick={() => onOpen(root.id)}>
            <span>{root.text || 'Unnamed'}</span><small>{branches(root.kids.length)}</small>
          </button>
          <ul>{g.bubbles.map((b, i) => { const k = root.kids[i]; return (
            <li key={k.id} style={pc(b.x, b.y, g.r)}>
              <button type="button" className={`maps-bubble s${slot(k, i)}`} aria-label={`${k.text || 'Unnamed idea'}, ${branches(k.kids.length)}. Open this branch`} onClick={() => onOpen(k.id)}>
                <span className={k.done ? 'strike' : ''}>{k.text || 'Unnamed'}</span><small>{branches(k.kids.length)}</small>
              </button>
            </li>); })}</ul>
        </div>
      </div>
      <button type="button" className="btn maps-grow" onClick={onAdd}><PlusIcon weight="bold" aria-hidden />Add a branch</button>
    </div>
  );
}

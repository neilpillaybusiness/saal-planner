/** Small charts, drawn at their real width so labels stay one size. The second series is dashed or a thinner column, so colour is never the only difference. */
import { useEffect, useId, useRef, useState } from 'react';
import { useMoney } from '@/lib/money';

const H = 190; const L = 48; const B = 18; const T = 8;
type Props = { weeks: string[]; a: number[]; b: number[]; names: [string, string] };

function useWidth() {
  const ref = useRef<HTMLElement>(null);
  const [width, setWidth] = useState(360);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.round(e.contentRect.width))));
    o.observe(ref.current!);
    return () => o.disconnect();
  }, []);
  return { ref, width };
}
/** Next round number up, so the gridlines read cleanly. */
const nice = (n: number) => { const p = 10 ** Math.floor(Math.log10(n)); return [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].map((m) => m * p).find((v) => v >= n)!; };

function Frame({ box, weeks, max, fmt, label, names, children }: { box: ReturnType<typeof useWidth>; weeks: string[]; max: number; fmt: (n: number) => string; label: string; names: [string, string]; children: React.ReactNode }) {
  const W = box.width;
  return <figure className="work-chart" ref={box.ref}>
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {[0, 0.5, 1].map((t) => { const y = T + (H - T - B) * (1 - t); return <g key={t}><line x1={L} x2={W} y1={y} y2={y} className="work-grid-line" /><text x={L - 5} y={y + 3} textAnchor="end">{fmt(max * t)}</text></g>; })}
      <text x={L} y={H - 4}>{weeks[0]}</text><text x={W} y={H - 4} textAnchor="end">{weeks[weeks.length - 1]}</text>
      {children}
    </svg>
    <figcaption className="tiny"><span><i className="work-key-a" />{names[0]}</span><span><i className="work-key-b" />{names[1]}</span></figcaption>
  </figure>;
}
const y = (v: number, max: number) => T + (H - T - B) * (1 - v / max);
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

export function Lines({ weeks, a, b, names }: Props) {
  const money = useMoney();
  const max = nice(Math.max(1, ...a, ...b));
  const box = useWidth(); const W = box.width;
  const x = (i: number) => L + 4 + (i * (W - L - 8)) / Math.max(1, weeks.length - 1);
  const id = useId(); const last = weeks.length - 1;
  const path = (v: number[]) => v.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(n, max).toFixed(1)}`).join(' ');
  return <Frame box={box} weeks={weeks} max={max} names={names} fmt={(n) => money(n, true)} label={`${names[0]} ${money(sum(a))} and ${names[1].toLowerCase()} ${money(sum(b))} over ${weeks.length} weeks. Latest week ${money(a[a.length - 1])} and ${money(b[b.length - 1])}.`}>
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--fill)" stopOpacity="0.16" /><stop offset="1" stopColor="var(--fill)" stopOpacity="0" /></linearGradient></defs>
    <path d={`${path(a)} L${x(last)} ${H - B} L${x(0)} ${H - B} Z`} fill={`url(#${id})`} />
    <path d={path(a)} className="work-line-a" /><path d={path(b)} className="work-line-b" />
    <circle cx={x(last)} cy={y(a[last], max)} r={5} className="work-dot" />
  </Frame>;
}
export function Columns({ weeks, a, b, names }: Props) {
  const even = nice(Math.max(2, ...a, ...b));
  const box = useWidth(); const W = box.width;
  const slot = (W - L) / weeks.length;
  const id = useId();
  return <Frame box={box} weeks={weeks} max={even} names={names} fmt={(n) => String(n)} label={`${sum(a)} ${names[0].toLowerCase()} and ${sum(b)} ${names[1].toLowerCase()} over ${weeks.length} weeks. Latest week ${a[a.length - 1]} and ${b[b.length - 1]}.`}>
    <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--fill)" /><stop offset="1" stopColor="var(--fill)" /></linearGradient></defs>
    {weeks.map((w, i) => { const now = i === weeks.length - 1; return <g key={w}>
      <rect className={now ? 'work-col-now' : 'work-col-a'} fill={now ? `url(#${id})` : undefined} x={L + i * slot + slot * 0.1} width={slot * 0.46} rx={Math.min(7, slot * 0.16)} y={y(a[i], even)} height={H - B - y(a[i], even)} />
      <rect className="work-col-b" x={L + i * slot + slot * 0.62} width={slot * 0.24} rx={Math.min(5, slot * 0.1)} y={y(b[i], even)} height={H - B - y(b[i], even)} />
    </g>; })}
  </Frame>;
}

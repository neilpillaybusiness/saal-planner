import { mean, OUTCOMES, type Finding } from './patterns.logic';

const W = 300; const H = 30; const PAD = 30; // room for a stack of dots at either end of the scale
/** Every day as a dot, one row per group, with a bar at the mean. Equal values stack. */
export function StripPlot({ f }: { f: Finding }) {
  const { lo = 0, hi = Math.ceil(Math.max(1, ...f.yes, ...f.no)) } = OUTCOMES[f.outcome];
  const x = (v: number) => PAD + ((v - lo) / (hi - lo || 1)) * (W - PAD * 2);
  const row = (values: number[], label: string, tone: 'fill' | 'rule-strong') => {
    const bins = new Map<number, number>();
    for (const v of values) { const px = Math.round(x(v) / 5) * 5; bins.set(px, (bins.get(px) ?? 0) + 1); }
    return <div className="pat-row">
      <span className="tiny"><i className="dot" style={{ background: `var(--${tone})` }} />{label}</span>
      <svg viewBox={`0 0 ${W} ${H}`} aria-hidden focusable="false">
        <line x1={PAD} x2={W - PAD} y1={H / 2} y2={H / 2} stroke="var(--rule)" />
        {[...bins].flatMap(([px, n]) => {
          // Five dots high, columns centred on the value.
          const cols = Math.ceil(n / 5); const step = Math.min(5, (PAD * 1.8) / cols);
          return Array.from({ length: n }, (_, i) => <circle key={`${px}-${i}`} cx={px + (Math.floor(i / 5) - (cols - 1) / 2) * step} cy={H / 2 + [0, -5.5, 5.5, -11, 11][i % 5]} r="2.4" fill={`var(--${tone})`} />);
        })}
        <rect x={x(mean(values)) - 2.5} y="0" width="5" height={H} rx="2.5" fill="var(--ink)" stroke="var(--stock)" strokeWidth="1.5" />
      </svg>
      <b className="fig small">{mean(values).toFixed(1)}</b>
    </div>;
  };
  return <figure className="pat-plot" role="img" aria-label={f.sentence}>
    {row(f.yes, f.factor.a, 'fill')}
    {row(f.no, f.factor.b, 'rule-strong')}
    <div className="pat-row pat-axis tiny quiet fig" aria-hidden><span /><div style={{ paddingInline: `${(PAD / W) * 100 - 1}%` }}><span>{lo}</span><span>{hi}{OUTCOMES[f.outcome].unit}</span></div><span /></div>
  </figure>;
}

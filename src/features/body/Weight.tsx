import { useCallback, useState } from 'react';
import { add, clampDay, diff, short, type ISO } from '@/lib/date';
import { say, setLog, useLog, useLogs, useSettings } from '@/store/store';
import { Blank, Block, Num } from '@/ui/kit';
import { weightIn, weightOut, weightUnit } from './units';

/** Mean of the readings in the seven days ending on `d`. */
export const trendAt = (points: { d: ISO; kg: number }[], d: ISO) => {
  const xs = points.filter((p) => diff(d, p.d) >= 0 && diff(d, p.d) < 7);
  return xs.reduce((a, p) => a + p.kg, 0) / xs.length;
};

export function Weight({ date }: { date: ISO }) {
  const [W, setW] = useState(320);
  const measure = useCallback((el: HTMLDivElement | null) => { if (!el) return; const o = new ResizeObserver(([e]) => e.contentRect.width && setW(e.contentRect.width)); o.observe(el); return () => o.disconnect(); }, []);
  const s = useSettings(); const u = s.units; const all = useLogs('weight'); const saved = useLog(date, 'weight')?.kg;
  const [draft, setDraft] = useState<{ date: ISO; n: number | undefined }>();
  const value = draft?.date === date ? draft.n : saved === undefined ? undefined : weightOut(saved, u);
  const from = clampDay(add(date, -59));
  const points = [...all].filter(([d]) => d >= from && d <= date).map(([d, v]) => ({ d, kg: v.kg })).sort((a, b) => a.d.localeCompare(b.d));
  const trend = points.map((p) => ({ d: p.d, kg: trendAt(points, p.d) }));
  const ys = points.map((p) => p.kg); const lo = Math.min(...ys) - 0.5; const hi = Math.max(...ys) + 0.5;
  const H = 140; const x = (d: ISO) => 40 + (diff(d, from) / 59) * (W - 48); const y = (kg: number) => 6 + ((hi - kg) / (hi - lo)) * (H - 12);
  const last = trend.at(-1);
  return (
    <Block title="Weight">
      <div className="stack">
        <form className="row wrap" onSubmit={(e) => { e.preventDefault(); if (!value || value <= 0) return say('Enter a weight first'); setLog(date, 'weight', { kg: weightIn(value, u) }); setDraft(undefined); say('Weight saved'); }}>
          <label className="body-inline small">Weight in {weightUnit(u)} <Num className="body-mid" value={value} min={1} step={0.1} onChange={(n) => setDraft({ date, n })} /></label>
          <button type="submit" className="btn">Save</button>
        </form>
        {!points.length ? <Blank>Optional. Add readings and a 7-day average smooths out day-to-day changes.</Blank> : (
          <div ref={measure}>
            <svg className="body-chart" viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label={`Weight over 60 days. Latest 7-day average ${weightOut(last!.kg, u)} ${weightUnit(u)}.`}>
              {[hi - 0.5, lo + 0.5].map((v, i) => <g key={i}><line className="base" x1="40" x2={W} y1={y(v)} y2={y(v)} /><text x="0" y={y(v) + 4}>{weightOut(v, u)}</text></g>)}
              {trend.length > 1 && <path className="area" d={`M${trend.map((p) => `${x(p.d)} ${y(p.kg)}`).join('L')}L${x(trend[trend.length - 1].d)} ${H}L${x(trend[0].d)} ${H}Z`} />}
              {points.map((p) => <circle key={p.d} className="point" cx={x(p.d)} cy={y(p.kg)} r="2.5" />)}
              {trend.length > 1 && <polyline className="trend" points={trend.map((p) => `${x(p.d)},${y(p.kg)}`).join(' ')} />}
              <circle className="latest" cx={x(last!.d)} cy={y(last!.kg)} r="5" />
              <text x="40" y={H + 13}>{short(from)}</text><text x={W} y={H + 13} textAnchor="end">{short(date)}</text>
            </svg>
            <p className="quiet small">Line: average of the readings in the previous 7 days. Dots: each reading. Latest average {weightOut(last!.kg, u)} {weightUnit(u)}.</p>
          </div>
        )}
      </div>
    </Block>
  );
}

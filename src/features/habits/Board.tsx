import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { day3, dom, dow, mon3, month, short, type ISO } from '@/lib/date';
import type { Habit } from '@/store/schema';
import { Sticker } from '@/ui/kit';
import { mark } from './actions';
import { isDue, key, type Checks, type State } from './habits.logic';

const WORD = { done: 'done', tiny: 'tiny version', skip: 'skipped' } as const;

export function Board({ habits, dates, checks, now, brush, onEdit }: { habits: Habit[]; dates: ISO[]; checks: Checks; now: ISO; brush: State; onEdit: (h: Habit) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const todayAt = dates.indexOf(now);
  const [at, setAt] = useState<[number, number]>([0, Math.max(0, todayAt < 0 ? dates.length - 1 : todayAt)]);
  // Land on the newest day when the board is wider than the screen.
  useLayoutEffect(() => { const b = box.current; if (b) b.scrollLeft = b.scrollWidth; }, [dates[0], dates.length]);
  useEffect(() => setAt(([r]) => [r, Math.max(0, todayAt < 0 ? dates.length - 1 : todayAt)]), [dates[0], dates.length]);
  const move = (e: KeyboardEvent) => {
    const d = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<string, [number, number]>)[e.key];
    if (!d || !(e.target as HTMLElement).classList.contains('sticker')) return;
    e.preventDefault();
    const r = Math.min(habits.length - 1, Math.max(0, at[0] + d[0])); const c = Math.min(dates.length - 1, Math.max(0, at[1] + d[1]));
    setAt([r, c]); box.current?.querySelector<HTMLElement>(`[data-cell="${r}:${c}"] button`)?.focus();
  };
  const row = Math.min(at[0], habits.length - 1);
  return (
    <div className="habits-board" ref={box} onKeyDown={move}>
      <table>
        <caption className="sr">Habit chart. Use the arrow keys to move between days.</caption>
        <thead><tr><th scope="col" className="habits-who">Habit</th>{dates.map((d) => <th scope="col" key={d} data-today={d === now || undefined} data-weekend={[0, 6].includes(dow(d)) || undefined} aria-label={short(d)}><span aria-hidden>{day3(dow(d)).slice(0, 1)}</span><b className="num" aria-hidden>{dom(d)}</b>{(dom(d) === 1 || d === dates[0]) && <em aria-hidden>{mon3(month(d))}</em>}</th>)}</tr></thead>
        <tbody>{habits.map((h, r) => <tr key={h.id}>
          <th scope="row" className="habits-who"><button type="button" onClick={() => onEdit(h)} aria-label={`Edit ${h.name}`}><span>{h.name}</span></button></th>
          {dates.map((d, c) => {
            const s = checks.get(key(h.id, d)); const future = d > now;
            return <td key={d} data-cell={`${r}:${c}`} data-today={d === now || undefined} data-off={!isDue(h, d) || undefined} data-state={s}>
              {future ? <span className="habits-future" /> : <Cell tab={r === row && c === at[1]} onFocus={() => setAt([r, c])}>
                <Sticker on={s === 'done'} half={s === 'tiny'} size={24} label={`${h.name}, ${short(d)}: ${s ? WORD[s] : isDue(h, d) ? 'not done' : 'not due'}`} onToggle={() => mark(h.id, d, s === brush ? undefined : brush)} />
              </Cell>}
            </td>;
          })}
        </tr>)}</tbody>
      </table>
    </div>
  );
}

/** Roving tab stop: the whole chart is one Tab press, arrows move inside it. */
function Cell({ tab, onFocus, children }: { tab: boolean; onFocus: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => { const b = ref.current?.querySelector('button'); if (b) b.tabIndex = tab ? 0 : -1; });
  return <span ref={ref} className="habits-cell" onFocus={onFocus}>{children}</span>;
}

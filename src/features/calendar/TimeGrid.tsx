import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { add, clock, day3, dom, dow, long, nowMin, today, type ISO } from '@/lib/date';
import { holidays } from '@/data/holidays';
import type { Occ } from '@/lib/recur';
import type { Event, Task } from '@/store/schema';
import { act, patch, put, uid, useSettings } from '@/store/store';
import { Sticker } from '@/ui/kit';
import type { SlotOf } from './common';
import { columns, fitLanes, rowSegs } from './layout';
import { PhaseStrip, usePhase } from './phase';
import { applyEdit } from './series';
import { TaskSheet } from '../today/Tasks';
import { useGridDrag, type DragItem, type Ghost } from './useGridDrag';

interface Props { days: ISO[]; occ: Occ[]; tasks: Task[]; slotOf: SlotOf; onDay: (d: ISO) => void; onEvent: (o: Occ) => void; onNew: (e: Partial<Event>) => void }
interface Block { occ?: Occ; task?: Task; item?: DragItem; start: number; end: number; /** piece of an overnight event */ part?: boolean; ghost?: boolean; title: string; slot: number; key: string }

const overnight = (o: Occ) => o.ev.start !== undefined && o.end === add(o.date, 1) && (o.ev.end ?? o.ev.start) <= o.ev.start;
const timed = (o: Occ) => o.ev.start !== undefined && (o.end === o.date || overnight(o));
const occItem = (o: Occ): DragItem => ({ key: o.key, date: o.date, start: o.ev.start!, end: o.ev.end ?? Math.min(1440, o.ev.start! + 60) });
const taskItem = (t: Task): DragItem => ({ key: `task:${t.id}`, date: t.date!, start: t.at!, end: Math.min(1440, t.at! + (t.mins ?? 30)) });
const tick = (t: Task) => patch('tasks', t.id, t.done ? { done: undefined, doneAt: undefined } : { done: 1, doneAt: Date.now() });

export function TimeGrid({ days, occ, tasks, slotOf, onDay, onEvent, onNew }: Props) {
  const { h24 } = useSettings(); const now = today(); const phase = usePhase(); const hols = holidays(useSettings().holidays);
  const [min, setMin] = useState(nowMin);
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { const t = setInterval(() => setMin(nowMin()), 30_000); return () => clearInterval(t); }, []);

  const [editing, setEditing] = useState<Task>();
  const commit = (g: Ghost) => {
    if (g.kind === 'create') return onNew({ date: g.date, start: g.start, end: g.end });
    const item = g.item!;
    if (g.date === item.date && g.start === item.start && g.end === item.end) return;
    const verb = g.kind === 'move' ? 'Moved' : 'Resized';
    const task = tasks.find((t) => `task:${t.id}` === item.key);
    if (task) return act(`${verb} ${task.title}`, () => patch('tasks', task.id, { date: g.date, at: g.start, ...(g.kind === 'resize' ? { mins: g.end - g.start } : {}) }));
    const found = occ.find((o) => o.key === item.key); if (!found) return;
    const { ev, date } = found;
    const { id: _i, u: _u, ...rest } = ev;
    act(`${verb} ${ev.title}${ev.repeat ? ', this one only' : ''}`, () => {
      for (const doc of applyEdit(ev, date, { ...rest, date: g.date, start: g.start, end: g.end }, 'one', uid())) put('events', doc);
    });
  };
  const { ghost, begin, dragged } = useGridDrag(scroller, commit);

  const first = Math.min(420, ...occ.filter((o) => timed(o) && days.includes(o.date)).map((o) => o.ev.start!), ...tasks.filter((t) => t.date && t.at !== undefined && days.includes(t.date)).map((t) => t.at!));
  const range = `${days[0]}:${days.length}`;
  useEffect(() => { const el = scroller.current!; el.scrollTop = Math.max(0, (first / 60) * (el.querySelector<HTMLElement>('[data-col]')!.offsetHeight / 24) - 8); }, [range]); // eslint-disable-line react-hooks/exhaustive-deps

  const lane = [
    ...occ.filter((o) => !timed(o)).map((o) => ({ date: o.date, end: o.end, at: o.ev.start, occ: o as Occ | undefined, task: undefined as Task | undefined })),
    ...tasks.filter((t) => t.date && t.at === undefined).map((t) => ({ date: t.date!, end: t.date!, at: 2000, occ: undefined, task: t })),
  ];
  const n = days.length; const max = n === 1 ? 12 : 4;
  const { shown, more } = fitLanes(rowSegs(lane, days[0], n), n, max);
  const cols = { '--cal-n': n } as CSSProperties;
  const rows = Math.min(max, Math.max(1, ...shown.map((s) => s.lane + 1), more.some(Boolean) ? max : 1));

  const blocksFor = (d: ISO): Block[] => [
    ...occ.filter(timed).flatMap((o): Block[] => {
      const base = { occ: o, title: o.ev.title, slot: slotOf(o.ev), key: o.key };
      const s = o.ev.start!;
      if (!overnight(o)) return o.date === d ? [{ ...base, item: occItem(o), start: s, end: occItem(o).end }] : [];
      if (o.date === d) return [{ ...base, start: s, end: 1440, part: true }];
      return o.end === d && o.ev.end ? [{ ...base, key: `${o.key}b`, start: 0, end: o.ev.end, part: true }] : [];
    }),
    ...tasks.filter((t) => t.date === d && t.at !== undefined).map((t): Block => ({ ...taskItem(t), task: t, item: taskItem(t), title: t.title, slot: 0 })),
  ];
  const ghostBlock = (): Block => {
    const task = tasks.find((t) => `task:${t.id}` === ghost!.item?.key);
    const o = occ.find((x) => x.key === ghost!.item?.key);
    return { key: 'ghost', ghost: true, task, occ: o, start: ghost!.start, end: ghost!.end, title: task?.title ?? o?.ev.title ?? 'New event', slot: task ? 0 : o ? slotOf(o.ev) : 1 };
  };

  return (
    <div className={`cal-time n${n}`} style={cols}>
      <div className="cal-thead">
        <span />
        {days.map((d) => (
          <button type="button" key={d} className={`cal-dayhead ${d === now ? 'today' : ''} ${dow(d) === 0 || dow(d) === 6 ? 'end' : ''}`} onClick={() => onDay(d)} title={`${long(d)}, open day`} aria-current={d === now ? 'date' : undefined}>
            <span>{day3(dow(d))} </span><b className="head num">{dom(d)}</b>{hols.has(d) && <small className="cal-hol">{hols.get(d)}</small>}<PhaseStrip p={phase(d)} word />
          </button>
        ))}
      </div>
      <div className="cal-allday" role="group" aria-label="All day and to-dos" style={{ gridTemplateRows: `repeat(${rows}, var(--cal-lane))` }}>
        <span className="cal-gutter">All day</span>
        {days.map((d, i) => <div key={d} className={`cal-slot ${dow(d) === 0 || dow(d) === 6 ? 'end' : ''}`} style={{ gridColumn: i + 2 }} onClick={() => onNew({ date: d })} aria-hidden />)}
        {shown.map(({ item, col, span, lane: l, contL, contR }) => {
          const pos = { gridColumn: `${col + 2} / span ${span}`, gridRow: l + 1 };
          if (item.task) { const t = item.task; return (
            <div key={t.id} className="cal-task" style={pos}>
              <Sticker on={!!t.done} size={18} label={`Done: ${t.title}`} onToggle={() => tick(t)} />
              <button type="button" className={t.done ? 'strike' : ''} title={t.title} onClick={() => setEditing(t)}>{t.title}</button>
            </div>
          ); }
          const o = item.occ!;
          return <button type="button" key={o.key} style={pos} title={o.ev.title} className={`tape cal-strip s${slotOf(o.ev)} ${contL ? 'contl' : ''} ${contR ? 'contr' : ''}`} onClick={() => onEvent(o)}><span className="cal-title">{o.ev.start !== undefined && `${clock(o.ev.start, h24)} `}{o.ev.title}</span></button>;
        })}
        {more.map((k, i) => k > 0 && <button type="button" key={`more${i}`} className="cal-more" style={{ gridColumn: i + 2, gridRow: max }} onClick={() => onDay(days[i])}>+{k} more<span className="sr"> on {long(days[i])}</span></button>)}
      </div>
      <div className="cal-scroll" ref={scroller}>
        <div className="cal-body">
          <div className="cal-hours" aria-hidden>{Array.from({ length: 23 }, (_, i) => <span key={i} className="num" style={{ '--at': i + 1 } as CSSProperties}>{clock((i + 1) * 60, h24)}</span>)}</div>
          {days.map((d) => {
            const blocks = blocksFor(d);
            const place = columns(blocks);
            // The block being dragged stays in the page (a touch is lost if its element goes); the ghost lies on top.
            if (ghost && ghost.date === d) { blocks.push(ghostBlock()); place.push({ col: 0, cols: 1 }); }
            return (
              <div key={d} data-col={d} className={`cal-col ${dow(d) === 0 || dow(d) === 6 ? 'end' : ''}`} onPointerDown={(e) => begin(e, 'create')}>
                {blocks.map((b, i) => {
                  const style = { '--from': b.start / 60, '--len': Math.max(b.end - b.start, 20) / 60, '--c-at': place[i].col, '--c-of': place[i].cols } as CSSProperties;
                  const movable = !!b.item && !b.occ?.ev.feed;
                  const when = `${clock(b.start, h24)} to ${clock(b.end, h24)}`;
                  const t = b.task;
                  return (
                    <div key={b.key} className={`cal-block ${t ? 'task' : `s${b.slot}`} ${t?.done ? 'done' : ''} ${b.ghost ? 'ghost' : ''} ${ghost?.item?.key === b.key ? 'lifted' : ''} ${b.end - b.start < 45 ? 'short' : ''}`} style={style}>
                      {t && <span className="cal-blockstick" onPointerDown={(e) => e.stopPropagation()}><Sticker on={!!t.done} size={18} label={`Done: ${t.title}`} onToggle={() => tick(t)} /></span>}
                      <button type="button" className="cal-blockin" title={`${t ? 'To-do: ' : ''}${b.title}, ${long(d)}, ${when}`}
                        onPointerDown={(e) => (movable ? begin(e, 'move', b.item) : e.stopPropagation())}
                        onClick={() => { if (dragged.current) return; if (t) setEditing(t); else if (b.occ) onEvent(b.occ); }}>
                        <b>{b.title}</b><span className="num">{when}</span>
                      </button>
                      {movable && <span className="cal-grip" aria-hidden onPointerDown={(e) => begin(e, 'resize', b.item)} />}
                    </div>
                  );
                })}
                {d === now && <i className="cal-now" style={{ '--from': min / 60 } as CSSProperties} aria-hidden />}
              </div>
            );
          })}
        </div>
      </div>
      {editing && <TaskSheet t={editing} onClose={() => setEditing(undefined)} />}
    </div>
  );
}

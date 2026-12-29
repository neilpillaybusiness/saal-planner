import { ArrowsOutSimpleIcon, CheckCircleIcon, FlagIcon, LinkSimpleIcon, ListChecksIcon, LightbulbIcon, TrashIcon, XIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { openAsk } from '@/ai/ask';
import { useAi } from '@/ai/config';
import { href } from '@/lib/route';
import { act, put, useOne } from '@/store/store';
import { short, today } from '@/lib/date';
import type { MapNode, Slot } from '@/store/schema';
import { COLOUR_NAMES } from '../habits/starters';
import { safeUrl } from '../library/picks';
import { find, flatten, liveLinks, progress, setLink } from './ops';

export interface Change { (fn: (n: MapNode) => MapNode, quiet?: boolean): void }
export interface Verbs { change: Change; done: () => void; remove: () => void; colour: (s: Slot) => void; moveTo: (id: string) => void; tree: (next: (root: MapNode) => MapNode, quiet?: boolean) => void; goal: () => void; paste: () => void; connect: () => void; focus: () => void; go: (id: string) => void }
const ICONS = ['⭐', '❗', '❓', '💡', '✅', '⏳', '📌', '🎯', '💰', '❤️', '🏠', '👥', '✈️', '📚', '🏃', '🍲', '🎵', '🧠', '🔥', '🌱', '🛠️', '📞', '🎁', '🚫'];

/** Everything about one idea, in one place. */
export function Details({ root, sel, verbs }: { root: MapNode; sel?: string; verbs: Verbs }) {
  const f = sel ? find(root, sel) : undefined; const task = useOne('tasks', f?.node.task); const goal = useOne('goals', f?.node.goal); const ai = !!useAi().config; const [icons, setIcons] = useState(false);
  if (!f) return <p className="quiet">Choose an idea to see and change everything about it.</p>;
  const { node: n, parent } = f; const top = !parent; const p = progress(n); const links = liveLinks(root).filter((l) => l.a === n.id || l.b === n.id); const url = safeUrl(n.url); const kids = n.kids.filter((k) => k.text);
  const set = (k: Partial<MapNode>, quiet = false) => verbs.change((x) => ({ ...x, ...k }), quiet);
  const toDo = () => act(`Added “${n.text}” to your to-dos`, () => set({ task: put('tasks', { title: n.text, pri: 2, date: today(), order: Date.now(), ...(n.done ? { done: 1 as const } : {}) }) }));
  const allToDo = () => { const list = kids.filter((k) => !k.done && !k.task); act(list.length ? `Added ${list.length} ${list.length === 1 ? 'to-do' : 'to-dos'}` : 'All of these are to-dos or done already', () => { const ids = new Map(list.map((k, i) => [k.id, put('tasks', { title: k.text, pri: 2, order: Date.now() + i })])); if (ids.size) verbs.change((x) => ({ ...x, kids: x.kids.map((k) => (ids.has(k.id) ? { ...k, task: ids.get(k.id) } : k)) })); }); };
  return <div className="maps-details" key={n.id}>
    <label className="field"><span>{top ? 'In the middle' : 'Idea'}</span><textarea className="input" rows={2} maxLength={200} value={n.text} onChange={(e) => set({ text: e.target.value.replace(/\n/g, ' ') }, true)} /></label>
    {p && p.all > 0 && !top && p.done > 0 && <p className="quiet small">{p.done} of {p.all} under it done.</p>}
    {ai && n.text && <div className="maps-ai"><button type="button" className="btn" onClick={() => openAsk(`Suggest five good ideas to add under “${n.text}”.`, true)}><LightbulbIcon weight="fill" aria-hidden />More ideas</button><button type="button" className="btn" onClick={() => openAsk(`Break “${n.text}” into clear steps, in order, and add them under it.`, true)}>Break into steps</button><button type="button" className="btn" onClick={() => openAsk(top ? 'What is missing from this map? Add it where it belongs.' : `What am I missing about “${n.text}”? Add it under it.`, true)}>What is missing?</button></div>}
    <div className="maps-pics"><button type="button" className="maps-pic" aria-expanded={icons} aria-label={n.icon ? `Picture ${n.icon}. Change it` : 'Add a picture'} onClick={() => setIcons(!icons)}>{n.icon ?? '+'}</button>{!top && <div className="maps-colours" role="group" aria-label="Colour">{COLOUR_NAMES.map((c, i) => <button type="button" key={c} aria-label={c} aria-pressed={n.slot === i + 1} className={`s${i + 1}`} onClick={() => verbs.colour((i + 1) as Slot)} />)}</div>}</div>
    {icons && <div className="maps-icons" role="group" aria-label="Pictures">{ICONS.map((x) => <button type="button" key={x} aria-pressed={n.icon === x} onClick={() => { set({ icon: n.icon === x ? undefined : x }); setIcons(false); }}>{x}</button>)}<input className="input" aria-label="Any other emoji" placeholder="Other" maxLength={8} onChange={(e) => { const g = [...new Intl.Segmenter().segment(e.target.value)][0]?.segment; if (g && /\p{Extended_Pictographic}/u.test(g)) { set({ icon: g }); setIcons(false); } }} />{n.icon && <button type="button" className="btn bare" onClick={() => { set({ icon: undefined }); setIcons(false); }}>None</button>}</div>}
    <label className="field"><span>Note</span><textarea className="input" rows={3} maxLength={4000} placeholder="Anything longer than a few words" value={n.note ?? ''} onChange={(e) => set({ note: e.target.value || undefined }, true)} /></label>
    <label className="field"><span>Link</span><input className="input" type="url" inputMode="url" placeholder="https://" maxLength={600} value={n.url ?? ''} onChange={(e) => set({ url: e.target.value.trim() || undefined }, true)} /></label>{url && <a className="link" href={url} target="_blank" rel="noreferrer">Open the link</a>}
    {!top && <div className="maps-turn"><button type="button" className="btn" aria-pressed={!!n.done} onClick={verbs.done}><CheckCircleIcon weight={n.done ? 'fill' : 'regular'} size={18} aria-hidden />{n.done ? 'Done' : 'Mark done'}</button>
      {task ? <p className="small">On your to-do list{task.date ? `, ${short(task.date)}` : ''}. <button type="button" className="link" onClick={() => set({ task: undefined })}>Unlink</button></p> : goal ? <p className="small">It is <a className="link" href={href('goals')}>one of your goals</a>. <button type="button" className="link" onClick={() => set({ goal: undefined })}>Unlink</button></p> : <><button type="button" className="btn" disabled={!n.text} onClick={toDo}><ListChecksIcon size={18} aria-hidden />Make it a to-do</button><button type="button" className="btn" disabled={!n.text} onClick={verbs.goal}><FlagIcon size={18} aria-hidden />Make it a goal</button></>}</div>}
    {kids.length > 1 && <button type="button" className="btn" onClick={allToDo}><ListChecksIcon size={18} aria-hidden />Make to-dos of the {kids.length} under it</button>}
    <section className="maps-sec"><h3>Connections</h3>{links.map((l) => { const other = find(root, l.a === n.id ? l.b : l.a)!.node; return <div key={l.id} className="maps-link"><button type="button" className="link" onClick={() => verbs.go(other.id)}>{other.text || 'Unnamed'}</button><input className="input" aria-label={`Words on the line to ${other.text}`} placeholder="Because" maxLength={40} value={l.text ?? ''} onChange={(e) => verbs.tree((r) => setLink(r, l.id, { text: e.target.value || undefined }), true)} /><button type="button" className="btn icon bare" aria-label={`Remove the line to ${other.text}`} onClick={() => verbs.tree((r) => setLink(r, l.id, null))}><XIcon weight="bold" /></button></div>; })}<button type="button" className="btn" onClick={verbs.connect}><LinkSimpleIcon size={18} aria-hidden />Connect it to another idea</button></section>
    <section className="maps-sec"><h3>Move and tidy</h3><div className="row wrap">{n.kids.length > 0 && !top && <button type="button" className="btn" onClick={verbs.focus}><ArrowsOutSimpleIcon size={18} aria-hidden />Work on just this branch</button>}<button type="button" className="btn" onClick={verbs.paste}>Paste a list under it</button></div>
      {!top && <label className="field"><span>Move it under</span><select className="input" value={parent.id} onChange={(e) => verbs.moveTo(e.target.value)}>{flatten(root).filter((o) => !find(n, o.node.id)).map((o) => <option key={o.node.id} value={o.node.id}>{`${'\u2003'.repeat(o.depth)}${o.node.text || 'Unnamed'}`}</option>)}</select></label>}
      {!top && <button type="button" className="btn danger" onClick={verbs.remove}><TrashIcon size={18} aria-hidden />Remove{n.kids.length ? ' it and all under it' : ''}</button>}</section>
  </div>;
}

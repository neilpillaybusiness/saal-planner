import { ArrowElbowDownRightIcon, CheckCircleIcon, DotsThreeIcon, PaletteIcon, PencilSimpleIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { act, put } from '@/store/store';
import type { MapNode, Slot } from '@/store/schema';
import { Field, Sheet } from '@/ui/kit';
import { COLOUR_NAMES } from '../habits/starters';
import { find, shift } from './ops';

export interface Verbs {
  child: () => void; sibling: () => void; rename: () => void; done: () => void; fold: () => void; remove: () => void;
  colour: (s: Slot) => void; moveTo: (to: string) => void; reorder: (next: (root: MapNode) => MapNode) => void; goal: () => void; paste: () => void;
}
const flat = (n: MapNode, depth = 0): { id: string; label: string }[] => [{ id: n.id, label: `${'\u2003'.repeat(depth)}${n.text || 'Unnamed'}` }, ...n.kids.flatMap((k) => flat(k, depth + 1))];

export function Actions({ root, sel, verbs }: { root: MapNode; sel?: string; verbs: Verbs }) {
  const [colours, setColours] = useState(false); const [more, setMore] = useState(false);
  const f = sel ? find(root, sel) : undefined;
  if (!f) return <div className="maps-actions"><p className="quiet small">Select an idea to add to it. Double tap to rename. Drag one onto another to move it.</p></div>;
  const { node, parent } = f; const top = !parent;
  const tasks = () => {
    const list = (node.kids.length ? node.kids : [node]).filter((k) => k.text && !k.done);
    act(list.length ? `Added ${list.length} ${list.length === 1 ? 'task' : 'tasks'}` : 'Everything here is already marked done', () => list.forEach((k, i) => put('tasks', { title: k.text, pri: 2, order: Date.now() + i })));
    setMore(false);
  };
  const then = (fn: () => void) => () => { setMore(false); fn(); };
  return (
    <div className="maps-actions">
      {colours && !top && <div className="maps-colours" role="group" aria-label="Branch colour">{COLOUR_NAMES.map((c, i) => <button type="button" key={c} aria-label={c} className={`s${i + 1}`} onClick={() => { verbs.colour((i + 1) as Slot); setColours(false); }} />)}</div>}
      <div className="maps-verbs" role="toolbar" aria-label={`Actions for ${node.text || 'this idea'}`}>
        <button type="button" onClick={verbs.child}><PlusIcon size={20} aria-hidden />Child</button>
        <button type="button" onClick={verbs.sibling} disabled={top}><ArrowElbowDownRightIcon size={20} aria-hidden />Sibling</button>
        <button type="button" onClick={verbs.rename}><PencilSimpleIcon size={20} aria-hidden />Rename</button>
        <button type="button" onClick={verbs.done} disabled={top} aria-pressed={!!node.done}><CheckCircleIcon size={20} weight={node.done ? 'fill' : 'regular'} aria-hidden />Done</button>
        <button type="button" onClick={() => setColours(!colours)} disabled={top} aria-expanded={colours}><PaletteIcon size={20} aria-hidden />Colour</button>
        <button type="button" onClick={verbs.remove} disabled={top}><TrashIcon size={20} aria-hidden />Remove</button>
        <button type="button" onClick={() => setMore(true)}><DotsThreeIcon size={20} weight="bold" aria-hidden />More</button>
      </div>
      {more && <Sheet title={node.text || 'This idea'} onClose={() => setMore(false)}>
        <div className="maps-more">
          <button type="button" className="btn" onClick={then(tasks)}>Turn into tasks</button>
          <button type="button" className="btn" onClick={then(verbs.goal)}>Turn branch into a goal</button>
          <button type="button" className="btn" onClick={then(verbs.paste)}>Paste an outline under this</button>
          {!!node.kids.length && !top && <button type="button" className="btn" onClick={then(verbs.fold)}>{node.shut ? 'Unfold branch' : 'Fold branch'}</button>}
          {!top && <button type="button" className="btn" disabled={!f.index} onClick={() => verbs.reorder((r) => shift(r, node.id, -1))}>Move up among its siblings</button>}
          {!top && <button type="button" className="btn" disabled={f.index === parent.kids.length - 1} onClick={() => verbs.reorder((r) => shift(r, node.id, 1))}>Move down among its siblings</button>}
        </div>
        {!top && <Field label="Move under"><select className="input" value={parent.id} onChange={(e) => { verbs.moveTo(e.target.value); setMore(false); }}>{flat(root).filter((o) => !find(node, o.id)).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}</select></Field>}
      </Sheet>}
    </div>
  );
}

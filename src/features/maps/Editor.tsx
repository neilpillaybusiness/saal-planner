import { ArrowClockwiseIcon, ArrowCounterClockwiseIcon, ArrowLeftIcon, CornersOutIcon, ExportIcon, MinusIcon, PlusIcon } from '@phosphor-icons/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { href } from '@/lib/route';
import { patch, say, uid, useOne } from '@/store/store';
import type { MapNode, MindMap } from '@/store/schema';
import { Seg } from '@/ui/kit';
import { Actions, type Verbs } from './Actions';
import { Bubbles } from './Bubbles';
import { neighbour } from './keys';
import { boundsOf, layout, type Mode, type Placed } from './layout';
import { Branches, Label } from './MapArt';
import { useMeasure } from './measure';
import { addChild, addSibling, count, find, freeSlot, move, recolour, remove, update } from './ops';
import { ExportSheet, GoalFromSheet, PasteSheet } from './Sheets';
import { useDoc } from './useDoc';
import { usePointers } from './usePointers';
import { useTween } from './useTween';
import { useView } from './useView';

export default function Editor({ id }: { id: string }) {
  const map = useOne('maps', id);
  if (!map) return <div className="page"><p className="blank">This map is not here. It may have been deleted. <a className="btn" href={href('maps')}>See all maps</a></p></div>;
  return <Open key={id} map={map} />;
}

const isPhone = () => window.innerWidth < 700;
/** Room kept clear at the foot of the canvas for the floating toolbar. */
const DOCK = 76;

function Open({ map }: { map: MindMap }) {
  const doc = useDoc(map.id); const measure = useMeasure();
  // Phones start as a tree without changing what the map is saved as.
  const [local, setLocal] = useState<Mode | undefined>(() => (isPhone() ? 'tree' : undefined));
  const mode = local ?? map.layout;
  const laid = useMemo(() => layout(map.root, mode, measure), [map.root, mode, measure]);
  const nodes = useTween(laid.nodes);
  const [sel, setSel] = useState<string | undefined>(map.root.id);
  const [edit, setEdit] = useState<{ id: string; value: string; fresh?: boolean }>();
  const [sheet, setSheet] = useState<'export' | 'goal' | 'paste'>();
  const box = useRef<HTMLDivElement>(null); const world = useRef<SVGGElement>(null);
  const { view, setView, fit, zoom, bounds } = useView(box);
  bounds.current = laid.bounds;
  // A map with branches opens on its bubbles; an empty one goes straight to the canvas.
  const [bubbles, setBubbles] = useState(() => map.root.kids.length > 0);
  /** The branch chosen on the bubbles, which the canvas should frame. */
  const framed = useRef<string>(undefined);
  useLayoutEffect(() => {
    if (bubbles) return;
    const under = new Set([framed.current]); laid.nodes.forEach((n) => { if (under.has(n.parent)) under.add(n.id); });
    const part = framed.current === map.root.id ? [] : laid.nodes.filter((n) => under.has(n.id));
    fit(part.length ? boundsOf(part, 40) : laid.bounds, isPhone());
  }, [bubbles, mode, measure]);
  const wantFocus = useRef(false);
  useEffect(() => { if (wantFocus.current && !edit && sel) { wantFocus.current = false; world.current?.querySelector<SVGGElement>(`[data-node="${sel}"]`)?.focus({ preventScroll: true }); } });

  // Keep the selected idea on screen.
  const target = laid.nodes.find((n) => n.id === sel);
  useEffect(() => {
    const r = box.current?.getBoundingClientRect(); if (!r || !target) return;
    setView((v) => {
      const nudge = (lo: number, hi: number, size: number) => (hi - lo > size - 32 ? 0 : lo < 16 ? 16 - lo : hi > size - 16 ? size - 16 - hi : 0);
      const dx = nudge((target.x - target.w / 2) * v.k + v.x, (target.x + target.w / 2) * v.k + v.x, r.width);
      const dy = nudge((target.y - target.h / 2) * v.k + v.y, (target.y + target.h / 2) * v.k + v.y, r.height - DOCK);
      return dx || dy ? { ...v, x: v.x + dx, y: v.y + dy } : v;
    });
  }, [sel, target?.x, target?.y]);

  const select = (next: string | undefined) => { wantFocus.current = true; setSel(next); };
  const rename = (nid = sel, seed?: string) => { const f = nid && find(doc.root(), nid); if (f) { setSel(nid); setEdit({ id: nid, value: seed ?? f.node.text }); } };
  const insert = (kind: 'child' | 'sibling') => {
    if (!sel) return;
    const root = doc.root(); const f = find(root, sel); if (!f) return;
    const asSibling = kind === 'sibling' && !!f.parent;
    const under = asSibling ? f.parent! : f.node;
    const node: MapNode = { id: uid(), text: '', kids: [], ...(under.id === root.id ? { slot: freeSlot(root) } : {}) };
    doc.commit(asSibling ? addSibling(root, sel, node) : addChild(root, sel, node));
    setSel(node.id); setEdit({ id: node.id, value: '', fresh: true });
  };
  const drop = (nid = sel) => {
    const root = doc.root(); const f = nid ? find(root, nid) : undefined; if (!f?.parent) return;
    const n = count(f.node);
    const next = f.parent.kids[f.index - 1] ?? f.parent.kids[f.index + 1] ?? f.parent;
    doc.commit(remove(root, f.node.id)); setEdit(undefined); select(next.id);
    say(`Removed ${f.node.text || 'an empty idea'}${n ? ` and ${n} under it` : ''}`, () => doc.commit(root));
  };
  /** Ends a rename. An idea that was just added and left blank is taken away again. */
  const finish = (refocus: boolean) => {
    if (!edit) return;
    const root = doc.root(); const value = edit.value.trim(); const f = find(root, edit.id);
    setEdit(undefined); if (refocus) wantFocus.current = true;
    if (!f) return;
    if (!value && edit.fresh) { doc.commit(remove(root, edit.id), true); setSel(f.parent?.id); return; }
    if (value !== f.node.text) doc.commit(update(root, edit.id, (n) => ({ ...n, text: value })), edit.fresh);
  };
  const change = (fn: (n: MapNode) => MapNode) => sel && doc.commit(update(doc.root(), sel, fn));
  const verbs: Verbs = {
    child: () => insert('child'), sibling: () => insert('sibling'), rename: () => rename(), remove: () => drop(),
    done: () => change((n) => ({ ...n, done: n.done ? undefined : 1 })),
    fold: () => change((n) => ({ ...n, shut: n.shut || !n.kids.length ? undefined : 1 })),
    colour: (s) => sel && doc.commit(recolour(doc.root(), sel, s)),
    moveTo: (to) => sel && doc.commit(move(doc.root(), sel, to)),
    reorder: (next) => doc.commit(next(doc.root())),
    goal: () => setSheet('goal'), paste: () => setSheet('paste'),
  };
  const { drag, handlers } = usePointers({ nodes: laid.nodes, view, setView, onSelect: select, onRename: rename, onDrop: (a, to) => { if (doc.commit(move(doc.root(), a, to))) select(a); } });

  const keys = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input, textarea, select, dialog')) return;
    const mod = e.metaKey || e.ctrlKey; const k = e.key;
    let used = true;
    if (mod && k.toLowerCase() === 'z') (e.shiftKey ? doc.redo : doc.undo)();
    else if (mod && k.toLowerCase() === 'y') doc.redo();
    else if (mod || e.altKey || !sel || !(e.target as Element).closest('[data-node]')) used = false;
    else if (k === 'Tab' && !e.shiftKey) insert('child');
    else if (k === 'Enter') insert('sibling');
    else if (k === 'F2') rename();
    else if (k === 'Delete') drop();
    else if (k === 'Backspace') { const n = find(doc.root(), sel)?.node; if (n && !n.text && !n.kids.length) drop(); }
    else if (k === ' ') verbs.fold();
    else if (k === 'Escape') { setSel(undefined); (e.target as HTMLElement).blur(); }
    else if (k.startsWith('Arrow')) { const to = neighbour(laid.nodes, sel, k); if (to) select(to); }
    else if (k.length === 1) rename(sel, k);
    else used = false;
    // Stops the app's one-letter shortcuts firing while the map has the keyboard.
    if (used) { e.preventDefault(); e.stopPropagation(); }
  };

  const openBranch = (nid: string) => { framed.current = nid; setBubbles(false); select(nid); };
  const addBranch = () => {
    const root = doc.root(); const node: MapNode = { id: uid(), text: '', kids: [], slot: freeSlot(root) };
    framed.current = undefined; setBubbles(false); doc.commit(addChild(root, root.id, node)); setSel(node.id); setEdit({ id: node.id, value: '', fresh: true });
  };
  const show = (v: Mode | 'bubbles') => {
    framed.current = undefined; setBubbles(v === 'bubbles'); if (v === 'bubbles') return;
    if (isPhone()) setLocal(v); else { setLocal(undefined); patch('maps', map.id, { layout: v }); }
  };
  const editing = edit && laid.nodes.find((n) => n.id === edit.id);
  const chosen = !edit && !drag ? nodes.find((n) => n.id === sel) : undefined;
  const at = (x: number, y: number) => ({ left: x * view.k + view.x, top: y * view.k + view.y });
  const tabStop = sel && nodes.some((n) => n.id === sel) ? sel : map.root.id;

  return (
    <div className="maps-editor" onKeyDown={keys}>
      <div className="maps-top">
        <a className="btn icon" href={href('maps')} aria-label="All maps"><ArrowLeftIcon size={20} weight="bold" /></a>
        <h1 className="grow">{map.title}</h1>
        <button type="button" className="btn icon bare" aria-label="Undo" disabled={!doc.canUndo} onClick={doc.undo}><ArrowCounterClockwiseIcon size={20} weight="bold" /></button>
        <button type="button" className="btn icon bare" aria-label="Redo" disabled={!doc.canRedo} onClick={doc.redo}><ArrowClockwiseIcon size={20} weight="bold" /></button>
        <Seg label="View" value={bubbles ? 'bubbles' : mode} onChange={show} options={[{ v: 'bubbles', label: 'Bubbles' }, { v: 'radial', label: 'Radial' }, { v: 'tree', label: 'Tree' }]} />
        {!bubbles && <>
          <span className="maps-zoom">
            <button type="button" className="btn icon bare" aria-label="Zoom out" onClick={() => zoom(0.8)}><MinusIcon size={18} weight="bold" /></button>
            <button type="button" className="btn icon bare" aria-label="Zoom in" onClick={() => zoom(1.25)}><PlusIcon size={18} weight="bold" /></button>
          </span>
          <button type="button" className="btn icon bare maps-fit" aria-label="Fit the whole map" onClick={() => { framed.current = undefined; fit(laid.bounds); }}><CornersOutIcon size={20} weight="bold" /></button>
        </>}
        <button type="button" className="btn icon bare" aria-label="Export" onClick={() => setSheet('export')}><ExportIcon size={20} weight="bold" /></button>
      </div>
      {bubbles && <Bubbles root={map.root} onOpen={openBranch} onAdd={addBranch} />}
      {/* The canvas stays mounted while hidden: exports are made from what it has painted. */}
      <div className="maps-stageroom" hidden={bubbles}>
      <div className="maps-canvas" ref={box} data-inset={DOCK}>
        <svg className="maps-svg" role="tree" aria-label={`Mind map: ${map.title}. Tab adds a child, Enter a sibling, arrows move, Escape leaves.`} {...handlers}>
          <defs><radialGradient id="maps-light"><stop offset="0" style={{ stopColor: 'var(--fill)', stopOpacity: 0.07 }} /><stop offset="1" style={{ stopColor: 'var(--fill)', stopOpacity: 0 }} /></radialGradient></defs>
          <g ref={world} transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
            <circle data-ui aria-hidden r={340} fill="url(#maps-light)" pointerEvents="none" />
            <Branches nodes={nodes} />
            {nodes.map((n) => <Node key={n.id} n={n} selected={n.id === sel} tab={n.id === tabStop} over={drag?.over === n.id} onFocus={() => setSel(n.id)} />)}
            {drag && <g data-ui opacity={0.75} transform={`translate(${drag.x},${drag.y})`} pointerEvents="none">{nodes.filter((n) => n.id === drag.id).map((n) => <Label key={n.id} n={n} />)}</g>}
          </g>
        </svg>
        {chosen && <button type="button" className="maps-plus" aria-label={`Add under ${chosen.node.text || 'this idea'}`} style={{ ...at(chosen.x + (chosen.side || 1) * (chosen.w / 2), chosen.y), marginLeft: (chosen.side || 1) * (chosen.depth > 0 && chosen.node.kids.length ? 14 * view.k + 32 : 24) }} onClick={() => insert('child')}><PlusIcon size={16} weight="bold" /></button>}
        {nodes.filter((n) => n.depth > 0 && n.node.kids.length && (n.node.shut || n.id === sel)).map((n) => <button type="button" key={n.id} className={`maps-fold s${n.slot}`} style={at(n.x + n.side * (n.w / 2 + 14), n.y)} aria-label={n.node.shut ? `Unfold ${n.node.text}, ${count(n.node)} hidden` : `Fold ${n.node.text}`} onClick={() => doc.commit(update(doc.root(), n.id, (x) => ({ ...x, shut: x.shut ? undefined : 1 })))}>{n.node.shut ? count(n.node) : '−'}</button>)}
        {editing && edit && <input className="maps-input" aria-label="Name of this idea" autoFocus value={edit.value} style={{ ...at(editing.x, editing.y), width: Math.max(180, editing.w * view.k + 24) }} enterKeyHint="done"
          onFocus={(e) => { if (edit.value.length > 1) e.currentTarget.select(); }} onChange={(e) => setEdit({ ...edit, value: e.target.value })} onBlur={() => finish(false)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.nativeEvent.isComposing) return;
            if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); const more = e.key === 'Tab' && !e.shiftKey && !!edit.value.trim(); finish(true); if (more) insert('child'); }
            else if (e.key === 'Escape') { e.preventDefault(); if (edit.fresh) { doc.commit(remove(doc.root(), edit.id), true); setSel(find(doc.root(), sel ?? '')?.node.id); } setEdit(undefined); wantFocus.current = true; }
            else if (e.key === 'Backspace' && !edit.value && !find(doc.root(), edit.id)?.node.kids.length) { e.preventDefault(); if (edit.fresh) { const p = find(doc.root(), edit.id)?.parent?.id; doc.commit(remove(doc.root(), edit.id), true); setEdit(undefined); select(p); } else drop(edit.id); }
          }} />}
      </div>
      <Actions root={map.root} sel={sel} verbs={verbs} />
      </div>
      {sheet === 'export' && world.current && <ExportSheet root={map.root} world={world.current} box={laid.bounds} onClose={() => setSheet(undefined)} />}
      {sheet === 'goal' && sel && find(map.root, sel) && <GoalFromSheet node={find(map.root, sel)!.node} onClose={() => setSheet(undefined)} />}
      {sheet === 'paste' && sel && <PasteSheet title="Paste an outline" action="Add to the map" onClose={() => setSheet(undefined)} onDone={(tree) => {
        const root = doc.root(); const list = tree.text === 'New map' && tree.kids.length ? tree.kids : [tree];
        doc.commit(list.reduce((r, n) => addChild(r, sel, sel === r.id ? { ...n, slot: freeSlot(r) } : { ...n, slot: undefined, kids: n.kids.map((k) => ({ ...k, slot: undefined })) }), root));
      }} />}
    </div>
  );
}

function Node({ n, selected, tab, over, onFocus }: { n: Placed; selected: boolean; tab: boolean; over: boolean; onFocus: () => void }) {
  return (
    <g className="maps-node" data-node={n.id} transform={`translate(${n.x},${n.y})`} role="treeitem" tabIndex={tab ? 0 : -1} aria-level={n.depth + 1} aria-selected={selected}
      aria-expanded={n.node.kids.length ? !n.node.shut : undefined} aria-label={`${n.node.text || 'Unnamed idea'}${n.node.done ? ', done' : ''}`} onFocus={onFocus}>
      <Label n={n} />
      {(selected || over) && <rect data-ui className={over ? 'maps-over' : 'maps-ring'} x={-n.w / 2 - 5} y={-n.h / 2 - 5} width={n.w + 10} height={n.h + 10} rx={Math.min(n.h / 2 + 5, 27)} />}
    </g>
  );
}

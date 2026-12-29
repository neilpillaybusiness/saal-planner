import { ArrowClockwiseIcon, ArrowCounterClockwiseIcon, ArrowElbowDownRightIcon, ArrowLeftIcon, CheckCircleIcon, ColumnsIcon, CornersOutIcon, ExportIcon, ListBulletsIcon, MagnifyingGlassIcon, MinusIcon, PlusIcon, SidebarSimpleIcon, StackIcon, TrashIcon, TreeStructureIcon, TreeViewIcon, XIcon } from '@phosphor-icons/react';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { AskButton } from '@/features/ask/AskButton';
import { href } from '@/lib/route';
import { act, patch, say, uid, useOne } from '@/store/store';
import type { MapNode, MindMap } from '@/store/schema';
import { Seg, Sheet } from '@/ui/kit';
import { neighbour } from './keys';
import { boundsOf, layout, type Mode, type Placed } from './layout';
import { List } from './List';
import { tick, useLive } from './live';
import { Branches, Label, Links } from './MapArt';
import { useMeasure } from './measure';
import { addChild, addSibling, beside, connect, count, find, flatten, foldTo, freeSlot, liveLinks, move, recolour, remove, reveal, update } from './ops';
import { Details, type Verbs } from './Panel';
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

const isPhone = () => window.innerWidth < 900;
/** Room kept clear at the foot of the canvas for the floating toolbar. */
const DOCK = 84; const SIDE = 'saal-map-details'; type View = Mode | 'list';
const VIEWS: { v: View; label: string; icon: typeof ListBulletsIcon }[] = [{ v: 'radial', label: 'Both sides', icon: TreeStructureIcon }, { v: 'tree', label: 'One side', icon: TreeViewIcon }, { v: 'columns', label: 'Columns', icon: ColumnsIcon }, { v: 'list', label: 'List', icon: ListBulletsIcon }];

function Open({ map }: { map: MindMap }) {
  const doc = useDoc(map.id); const measure = useMeasure(); const live = useLive(map.root);
  // Phones start on the side that fits them, without changing what the map is saved as.
  const [local, setLocal] = useState<View | undefined>(() => (isPhone() && map.layout === 'radial' ? 'tree' : undefined));
  const mode = local ?? map.layout; const list = mode === 'list'; const drawn: Mode = mode === 'list' ? 'radial' : mode;
  const [only, setOnly] = useState<string>(); const part = only ? find(live, only) : undefined; const shown = part?.node ?? live;
  const laid = useMemo(() => layout(shown === live ? live : { ...shown, shut: undefined }, drawn, measure, part?.node.slot), [shown, live, drawn, measure, part?.node.slot]);
  const nodes = useTween(laid.nodes);
  const [sel, setSel] = useState<string | undefined>(map.root.id);
  const [edit, setEdit] = useState<{ id: string; value: string; fresh?: boolean }>();
  const [sheet, setSheet] = useState<'export' | 'goal' | 'paste' | 'details'>();
  const [side, setSide] = useState(() => localStorage.getItem(SIDE) !== '0'); const [wire, setWire] = useState<string>(); const [q, setQ] = useState<string>(); const [levels, setLevels] = useState(false);
  const box = useRef<HTMLDivElement>(null); const world = useRef<SVGGElement>(null);
  const { view, setView, fit, zoom, bounds } = useView(box);
  bounds.current = laid.bounds;
  useLayoutEffect(() => { if (!list) fit(laid.bounds, isPhone()); }, [drawn, list, measure, only]);
  // Opening or closing the details changes the room there is, so the map is fitted again.
  useLayoutEffect(() => { const el = box.current; if (!el) return; let w = el.clientWidth; const o = new ResizeObserver(() => { if (Math.abs(el.clientWidth - w) > 120 && el.clientWidth) { w = el.clientWidth; fit(bounds.current, isPhone()); } }); o.observe(el); return () => o.disconnect(); }, [list]);
  const wantFocus = useRef(false);
  useEffect(() => { if (wantFocus.current && !edit && sel) { wantFocus.current = false; world.current?.querySelector<SVGGElement>(`[data-node="${sel}"]`)?.focus({ preventScroll: true }); } });
  useEffect(() => { if (only && !find(map.root, only)) setOnly(undefined); }, [map.root, only]);

  // Keep the selected idea on screen.
  const target = laid.nodes.find((n) => n.id === sel);
  useEffect(() => {
    const r = box.current?.getBoundingClientRect(); if (!r?.width || !target) return;
    setView((v) => {
      const nudge = (lo: number, hi: number, size: number) => (hi - lo > size - 32 ? 0 : lo < 16 ? 16 - lo : hi > size - 16 ? size - 16 - hi : 0);
      const dx = nudge((target.x - target.w / 2) * v.k + v.x, (target.x + target.w / 2) * v.k + v.x, r.width);
      const dy = nudge((target.y - target.h / 2) * v.k + v.y, (target.y + target.h / 2) * v.k + v.y, r.height - DOCK);
      return dx || dy ? { ...v, x: v.x + dx, y: v.y + dy } : v;
    });
  }, [sel, target?.x, target?.y]);

  const link = (to: string) => { const root = doc.root(); if (wire && doc.commit(connect(root, wire, to, uid()))) say('Connected', () => doc.commit(root)); else if (wire && wire !== to) say('Those two are joined already'); setWire(undefined); };
  const select = (next: string | undefined) => { if (wire && next) return link(next); if (wire) setWire(undefined); wantFocus.current = true; setSel(next); };
  /** Goes to an idea wherever it is, opening whatever hides it. */
  const goTo = (id: string) => { doc.commit(reveal(doc.root(), id), true); if (only && !find(find(doc.root(), only)?.node ?? doc.root(), id)) setOnly(undefined); setSel(id); };
  const rename = (nid = sel, seed?: string) => { const f = nid && find(doc.root(), nid); if (f) { setSel(nid); setEdit({ id: nid, value: seed ?? f.node.text }); } };
  const insert = (kind: 'child' | 'sibling', at = sel) => {
    if (!at) return;
    const root = doc.root(); const f = find(root, at); if (!f) return;
    const asSibling = kind === 'sibling' && !!f.parent && at !== only;
    const under = asSibling ? f.parent! : f.node;
    const node: MapNode = { id: uid(), text: '', kids: [], ...(under.id === root.id ? { slot: freeSlot(root) } : {}) };
    doc.commit(asSibling ? addSibling(root, at, node) : addChild(root, at, node));
    setSel(node.id); setEdit({ id: node.id, value: '', fresh: true });
  };
  const drop = (nid = sel) => {
    const root = doc.root(); const f = nid ? find(root, nid) : undefined; if (!f?.parent) return;
    const n = count(f.node);
    const next = f.parent.kids[f.index - 1] ?? f.parent.kids[f.index + 1] ?? f.parent;
    doc.commit(remove(root, f.node.id)); setEdit(undefined); setSheet(undefined); select(next.id);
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
  const done = (n = sel ? find(live, sel)?.node : undefined) => { if (!n || n.id === map.root.id) return; const raw = find(doc.root(), n.id)?.node; if (raw && !tick(raw)) doc.commit(update(doc.root(), n.id, (x) => ({ ...x, done: x.done ? undefined : 1 }))); };
  const fold = (id = sel) => id && doc.commit(update(doc.root(), id, (n) => ({ ...n, shut: n.shut || !n.kids.length ? undefined : 1 })));
  /** Typing in the details is one step to undo, not one per letter. */
  const typing = useRef<string>(undefined);
  const verbs: Verbs = {
    change: (fn, quiet) => { if (!sel) return; const same = quiet && typing.current === sel; typing.current = quiet ? sel : undefined; doc.commit(update(doc.root(), sel, fn), same); },
    done: () => done(), remove: () => drop(), colour: (s) => sel && doc.commit(recolour(doc.root(), sel, s)), moveTo: (to) => sel && doc.commit(move(doc.root(), sel, to)),
    tree: (next, quiet) => doc.commit(next(doc.root()), quiet), goal: () => setSheet('goal'), paste: () => setSheet('paste'), go: goTo,
    connect: () => { setSheet(undefined); if (list) setView2(isPhone() ? 'tree' : 'radial'); setWire(sel); }, focus: () => { setSheet(undefined); setOnly(sel); },
  };
  const { drag, handlers } = usePointers({ nodes: laid.nodes, view, setView, onSelect: select, onRename: rename, onBlank: () => insert('child', only ?? map.root.id),
    onDrop: (a, to, where) => { const root = doc.root(); if (doc.commit(where === 'in' ? move(root, a, to) : beside(root, a, to, where))) setSel(a); } });

  const keys = (e: KeyboardEvent) => {
    if ((e.target as HTMLElement).closest('input, textarea, select, dialog')) return;
    const mod = e.metaKey || e.ctrlKey; const k = e.key;
    let used = true;
    if (mod && k.toLowerCase() === 'z') (e.shiftKey ? doc.redo : doc.undo)();
    else if (mod && k.toLowerCase() === 'y') doc.redo();
    else if (mod && k.toLowerCase() === 'f') setQ('');
    else if (k === 'Escape' && (wire || q !== undefined)) { setWire(undefined); setQ(undefined); }
    else if (mod || e.altKey || !sel || !(e.target as Element).closest('[data-node]')) used = false;
    else if (k === 'Tab' && !e.shiftKey) insert('child');
    else if (k === 'Enter') { if (wire) link(sel); else insert('sibling'); }
    else if (k === 'F2') rename();
    else if (k === 'Delete') drop();
    else if (k === 'Backspace') { const n = find(doc.root(), sel)?.node; if (n && !n.text && !n.kids.length) drop(); }
    else if (k === ' ') fold();
    else if (k === 'Escape') { setSel(undefined); (e.target as HTMLElement).blur(); }
    else if (k.startsWith('Arrow')) { const to = neighbour(laid.nodes, sel, k); if (to) { wantFocus.current = true; setSel(to); } }
    else if (k.length === 1) rename(sel, k);
    else used = false;
    // Stops the app's one-letter shortcuts firing while the map has the keyboard.
    if (used) { e.preventDefault(); e.stopPropagation(); }
  };

  const setView2 = (v: View) => { setWire(undefined); if (isPhone() && v !== 'list') setLocal(v); else { setLocal(undefined); patch('maps', map.id, { layout: v }); } };
  const found = useMemo(() => { const w = q?.trim().toLowerCase(); return w ? flatten(live).filter((r) => `${r.node.text} ${r.node.note ?? ''}`.toLowerCase().includes(w)).map((r) => r.node.id) : []; }, [q, live]);
  const next = (by = 1) => { if (found.length) goTo(found[(found.indexOf(sel ?? '') + by + found.length) % found.length]); };
  const lit = q?.trim() ? new Set(found) : undefined;
  const editing = edit && laid.nodes.find((n) => n.id === edit.id);
  const chosen = !edit && !drag && !wire ? nodes.find((n) => n.id === sel) : undefined; const over = drag?.over ? nodes.find((n) => n.id === drag.over) : undefined;
  const at = (x: number, y: number) => ({ left: x * view.k + view.x, top: y * view.k + view.y });
  const tabStop = sel && nodes.some((n) => n.id === sel) ? sel : shown.id; const picked = sel ? find(live, sel) : undefined; const deep = Math.max(...flatten(map.root).map((r) => r.depth));
  const crumbs: MapNode[] = []; if (only) for (let f = find(map.root, only)?.parent; f; f = find(map.root, f.id)?.parent) crumbs.unshift(f);
  const toggleSide = () => { if (isPhone()) return setSheet('details'); localStorage.setItem(SIDE, side ? '0' : '1'); setSide(!side); };
  const details = <Details root={live} sel={sel} verbs={verbs} />;

  return (
    <div className={`maps-editor ${side ? 'with-side' : ''}`} onKeyDown={keys}>
      <div className="maps-top">
        <a className="btn icon" href={href('maps')} aria-label="All maps"><ArrowLeftIcon size={20} weight="bold" /></a>
        <h1 className="grow">{map.title}</h1>
        <div className="maps-tools">
          <button type="button" className="btn icon bare" aria-label="Undo" disabled={!doc.canUndo} onClick={doc.undo}><ArrowCounterClockwiseIcon size={20} weight="bold" /></button>
          <button type="button" className="btn icon bare" aria-label="Redo" disabled={!doc.canRedo} onClick={doc.redo}><ArrowClockwiseIcon size={20} weight="bold" /></button>
          <button type="button" className="btn icon bare" aria-label="Find in this map" aria-expanded={q !== undefined} onClick={() => setQ(q === undefined ? '' : undefined)}><MagnifyingGlassIcon size={20} weight="bold" /></button>
          {!list && deep > 1 && <span className="maps-pop"><button type="button" className="btn icon bare" aria-label="How much to show" aria-expanded={levels} onClick={() => setLevels(!levels)}><StackIcon size={20} weight="bold" /></button>{levels && <span className="maps-menu" role="group" aria-label="How much to show">{[1, 2, 3].filter((n) => n < deep).map((n) => <button type="button" key={n} onClick={() => { doc.commit(foldTo(doc.root(), n)); setLevels(false); }}>{n === 1 ? 'Main branches' : `${n} levels`}</button>)}<button type="button" onClick={() => { doc.commit(foldTo(doc.root(), 99)); setLevels(false); }}>Everything</button></span>}</span>}
          <button type="button" className="btn icon bare" aria-label="Export" onClick={() => setSheet('export')}><ExportIcon size={20} weight="bold" /></button>
          <AskButton inline />
          <button type="button" className="btn icon bare maps-side-on" aria-label={side ? 'Hide the details' : 'Show the details'} aria-pressed={side} onClick={toggleSide}><SidebarSimpleIcon size={20} weight={side ? 'fill' : 'bold'} style={{ transform: 'scaleX(-1)' }} /></button>
        </div>
        <Seg label="View" value={mode} onChange={setView2} options={VIEWS.map(({ v, label, icon: I }) => ({ v, title: label, label: <span className="maps-view"><I size={18} weight="bold" aria-hidden /><span>{label}</span></span> }))} />
      </div>
      {q !== undefined && <div className="maps-find"><input className="input" autoFocus aria-label="Find in this map" placeholder="Find in this map" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); next(e.shiftKey ? -1 : 1); } else if (e.key === 'Escape') { e.stopPropagation(); setQ(undefined); } }} /><span className="quiet small" aria-live="polite">{q.trim() ? (found.length ? `${Math.max(0, found.indexOf(sel ?? '')) + 1} of ${found.length}` : 'Nothing found') : ''}</span><button type="button" className="btn" disabled={!found.length} onClick={() => next()}>Next</button><button type="button" className="btn icon bare" aria-label="Close" onClick={() => setQ(undefined)}><XIcon weight="bold" /></button></div>}
      {part && <nav className="maps-crumbs" aria-label="Where you are"><button type="button" className="link" onClick={() => setOnly(undefined)}>Whole map</button>{crumbs.slice(1).map((c) => <span key={c.id}><button type="button" className="link" onClick={() => setOnly(c.id)}>{c.text || 'Unnamed'}</button></span>)}<b>{part.node.text || 'Unnamed'}</b></nav>}
      <div className="maps-body">
        {list && <List root={shown} doc={doc} sel={sel} onSelect={setSel} onTick={done} />}
        {/* The canvas stays mounted while hidden: exports are made from what it has painted. */}
        <div className="maps-stageroom" hidden={list}>
          <div className={`maps-canvas ${wire ? 'wiring' : ''}`} ref={box} data-inset={DOCK}>
            <svg className="maps-svg" role="tree" aria-label={`Mind map: ${map.title}. Tab adds an idea under this one, Enter one beside it, arrows move, Escape leaves.`} {...handlers}>
              <defs><radialGradient id="maps-light"><stop offset="0" style={{ stopColor: 'var(--fill)', stopOpacity: 0.09 }} /><stop offset="1" style={{ stopColor: 'var(--fill)', stopOpacity: 0 }} /></radialGradient><pattern id="maps-dots" width={28 * view.k} height={28 * view.k} x={view.x} y={view.y} patternUnits="userSpaceOnUse"><circle cx="1.2" cy="1.2" r="1.2" style={{ fill: 'var(--rule-strong)' }} opacity={view.k > 0.45 ? 0.5 : 0} /></pattern></defs>
              <rect data-ui aria-hidden width="100%" height="100%" fill="url(#maps-dots)" />
              <g ref={world} transform={`translate(${view.x},${view.y}) scale(${view.k})`}>
                <circle data-ui aria-hidden r={380} fill="url(#maps-light)" pointerEvents="none" />
                <Branches nodes={nodes} dim={lit} /><Links nodes={nodes} links={liveLinks(live)} />
                {nodes.map((n) => <Node key={n.id} n={n} selected={n.id === sel} tab={n.id === tabStop} over={drag?.over === n.id && drag.where === 'in'} from={wire === n.id} dim={!!lit && !lit.has(n.id)} onFocus={() => { if (!wire) setSel(n.id); }} />)}
                {over && drag!.where !== 'in' && (over.hang === 'down' ? <rect data-ui className="maps-gap" x={over.x + (drag!.where === 'after' ? 1 : -1) * (over.w / 2 + 14) - 2} y={over.y - over.h / 2 - 4} width={4} height={over.h + 8} rx={2} /> : <rect data-ui className="maps-gap" x={over.x - over.w / 2} y={over.y + (drag!.where === 'after' ? 1 : -1) * (over.h / 2 + 5) - 2} width={over.w} height={4} rx={2} />)}
                {drag && <g data-ui opacity={0.8} transform={`translate(${drag.x},${drag.y})`} pointerEvents="none">{nodes.filter((n) => n.id === drag.id).map((n) => <Label key={n.id} n={n} />)}</g>}
              </g>
            </svg>
            {chosen && <button type="button" className="maps-plus" aria-label={`Add under ${chosen.node.text || 'this idea'}`} style={chosen.hang === 'side' ? { ...at(chosen.x + (chosen.side || 1) * (chosen.w / 2), chosen.y), marginLeft: (chosen.side || 1) * (chosen.depth > 0 && chosen.node.kids.length ? 14 * view.k + 32 : 24) } : { ...at(chosen.x + chosen.w / 2, chosen.y), marginLeft: chosen.node.kids.length ? 14 * view.k + 32 : 24 }} onClick={() => insert('child')}><PlusIcon size={16} weight="bold" /></button>}
            {nodes.filter((n) => n.depth > 0 && n.node.kids.length && (n.node.shut || n.id === sel)).map((n) => <button type="button" key={n.id} className={`maps-fold s${n.slot}`} style={at(n.x + (n.hang === 'side' ? n.side : 1) * (n.w / 2 + 14), n.y)} aria-label={n.node.shut ? `Unfold ${n.node.text}, ${count(n.node)} hidden` : `Fold ${n.node.text}`} onClick={() => fold(n.id)}>{n.node.shut ? count(n.node) : '−'}</button>)}
            {editing && edit && <input className="maps-input" aria-label="Name of this idea" autoFocus maxLength={200} value={edit.value} style={{ ...at(editing.x, editing.y), width: Math.max(180, editing.w * view.k + 24) }} enterKeyHint="done"
              onFocus={(e) => { if (edit.value.length > 1) e.currentTarget.select(); }} onChange={(e) => setEdit({ ...edit, value: e.target.value })} onBlur={() => finish(false)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.nativeEvent.isComposing) return;
                if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); const more = !!edit.value.trim() && (e.key === 'Tab' ? !e.shiftKey && 'child' : edit.fresh && 'sibling'); finish(true); if (more) insert(more); }
                else if (e.key === 'Escape') { e.preventDefault(); if (edit.fresh) { const p = find(doc.root(), edit.id)?.parent?.id; doc.commit(remove(doc.root(), edit.id), true); setSel(p); } setEdit(undefined); wantFocus.current = true; }
                else if (e.key === 'Backspace' && !edit.value && !find(doc.root(), edit.id)?.node.kids.length) { e.preventDefault(); if (edit.fresh) { const p = find(doc.root(), edit.id)?.parent?.id; doc.commit(remove(doc.root(), edit.id), true); setEdit(undefined); select(p); } else drop(edit.id); }
              }} />}
            <div className="maps-zoom"><button type="button" aria-label="Zoom in" onClick={() => zoom(1.25)}><PlusIcon size={18} weight="bold" /></button><button type="button" aria-label="Zoom out" onClick={() => zoom(0.8)}><MinusIcon size={18} weight="bold" /></button><button type="button" aria-label="Fit the whole map" onClick={() => fit(laid.bounds)}><CornersOutIcon size={18} weight="bold" /></button></div>
          </div>
          {wire ? <div className="maps-actions"><p className="small">Now choose the idea to connect <b>{find(live, wire)?.node.text || 'it'}</b> to. <button type="button" className="link" onClick={() => setWire(undefined)}>Cancel</button></p></div>
            : <div className="maps-actions">{picked ? <div className="maps-verbs" role="toolbar" aria-label={`Actions for ${picked.node.text || 'this idea'}`}>
              <button type="button" onClick={() => insert('child')}><PlusIcon size={20} aria-hidden />Under</button>
              <button type="button" onClick={() => insert('sibling')} disabled={!picked.parent || sel === only}><ArrowElbowDownRightIcon size={20} aria-hidden />Beside</button>
              <button type="button" onClick={() => done()} disabled={!picked.parent} aria-pressed={!!picked.node.done}><CheckCircleIcon size={20} weight={picked.node.done ? 'fill' : 'regular'} aria-hidden />Done</button>
              <button type="button" onClick={() => drop()} disabled={!picked.parent}><TrashIcon size={20} aria-hidden />Remove</button>
              <button type="button" className="maps-details-on" onClick={toggleSide}><SidebarSimpleIcon size={20} aria-hidden />Details</button>
            </div> : <p className="quiet small">Choose an idea, or tap twice on empty space to add a branch.</p>}</div>}
        </div>
        {side && <aside className="maps-side" aria-label="Details">{details}</aside>}
      </div>
      {sheet === 'details' && <Sheet title="Details" onClose={() => setSheet(undefined)}>{details}</Sheet>}
      {sheet === 'export' && world.current && <ExportSheet root={live} world={world.current} box={laid.bounds} onClose={() => setSheet(undefined)} />}
      {sheet === 'goal' && sel && find(live, sel) && <GoalFromSheet node={find(live, sel)!.node} onAdd={(add) => act(`Added the goal “${find(live, sel)!.node.text}”`, () => { const goal = add(); doc.commit(update(doc.root(), sel, (n) => ({ ...n, goal }))); })} onClose={() => setSheet(undefined)} />}
      {sheet === 'paste' && sel && <PasteSheet title="Paste a list" action="Add to the map" onClose={() => setSheet(undefined)} onDone={(tree) => {
        const root = doc.root(); const items = tree.text === 'New map' && tree.kids.length ? tree.kids : [tree];
        doc.commit(items.reduce((r, n) => addChild(r, sel, sel === r.id ? { ...n, slot: freeSlot(r) } : { ...n, slot: undefined, kids: n.kids.map((k) => ({ ...k, slot: undefined })) }), root));
      }} />}
    </div>
  );
}

function Node({ n, selected, tab, over, from, dim, onFocus }: { n: Placed; selected: boolean; tab: boolean; over: boolean; from: boolean; dim: boolean; onFocus: () => void }) {
  return (
    <g className="maps-node" data-node={n.id} transform={`translate(${n.x},${n.y})`} role="treeitem" tabIndex={tab ? 0 : -1} aria-level={n.depth + 1} aria-selected={selected}
      aria-expanded={n.node.kids.length ? !n.node.shut : undefined} aria-label={`${n.node.text || 'Unnamed idea'}${n.node.done ? ', done' : ''}`} onFocus={onFocus}>
      <Label n={n} dim={dim} />
      {(selected || over || from) && <rect data-ui className={over || from ? 'maps-over' : 'maps-ring'} x={-n.w / 2 - 5} y={-n.h / 2 - 5} width={n.w + 10} height={n.h + 10} rx={n.depth > 1 ? 13 : Math.min(n.h / 2 + 5, n.depth ? 21 : 31)} />}
    </g>
  );
}

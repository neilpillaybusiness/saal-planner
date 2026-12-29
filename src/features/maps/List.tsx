import { useLayoutEffect, useRef } from 'react';
import { uid } from '@/store/store';
import type { MapNode } from '@/store/schema';
import { Sticker } from '@/ui/kit';
import { addSibling, addChild, find, flatten, freeSlot, indent, outdent, remove, shift, update } from './ops';
import type { useDoc } from './useDoc';

/** The same map as a plain list you can type straight into. Quickest on a phone, and for getting a lot down. */
export function List({ root, doc, sel, onSelect, onTick }: { root: MapNode; doc: ReturnType<typeof useDoc>; sel?: string; onSelect: (id: string) => void; onTick: (n: MapNode) => void }) {
  const box = useRef<HTMLDivElement>(null); const want = useRef<string>(undefined); const typed = useRef<string>(undefined);
  useLayoutEffect(() => { if (!want.current) return; const el = box.current?.querySelector<HTMLTextAreaElement>(`[data-row="${want.current}"]`); if (el) { want.current = undefined; el.focus(); el.setSelectionRange(el.value.length, el.value.length); } });
  const rows = flatten(root); const top = root.id;
  const add = (after: MapNode) => { const r = doc.root(); const f = find(r, after.id)!; const node: MapNode = { id: uid(), text: '', kids: [], ...(!f.parent || f.parent.id === r.id ? { slot: freeSlot(r) } : {}) }; want.current = node.id; typed.current = node.id; doc.commit(!f.parent || after.kids.length ? update(addChild(r, after.id, node), after.id, (n) => ({ ...n, kids: [node, ...n.kids.filter((k) => k.id !== node.id)] })) : addSibling(r, after.id, node)); onSelect(node.id); };
  const key = (e: React.KeyboardEvent<HTMLTextAreaElement>, n: MapNode, i: number) => {
    if (e.nativeEvent.isComposing) return; const step = (to: number) => { const t = rows[to]; if (t) { e.preventDefault(); want.current = t.node.id; onSelect(t.node.id); box.current?.querySelector<HTMLTextAreaElement>(`[data-row="${t.node.id}"]`)?.focus(); } };
    if (e.key === 'Enter') { e.preventDefault(); add(n); } else if (e.key === 'Tab') { const next = (e.shiftKey ? outdent : indent)(doc.root(), n.id); if (next !== doc.root()) { e.preventDefault(); want.current = n.id; doc.commit(next); } }
    else if (e.key === 'Backspace' && !n.text && !n.kids.length && n.id !== top) { e.preventDefault(); const up = rows[i - 1]; doc.commit(remove(doc.root(), n.id)); if (up) { want.current = up.node.id; onSelect(up.node.id); } }
    else if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) { e.preventDefault(); want.current = n.id; doc.commit(shift(doc.root(), n.id, e.key === 'ArrowUp' ? -1 : 1)); } else if (e.key === 'ArrowUp' && e.currentTarget.selectionStart === 0) step(i - 1); else if (e.key === 'ArrowDown' && e.currentTarget.selectionStart === n.text.length) step(i + 1);
    e.stopPropagation();
  };
  return <div className="maps-list-view" ref={box}><ul>{rows.map(({ node: n, depth }, i) => { const slot = depth === 0 ? undefined : (rows.slice(0, i + 1).findLast((r) => r.depth === 1)?.node); const s = n.slot ?? slot?.slot ?? (((root.kids.findIndex((k) => k.id === slot?.id) % 8) + 1) || 1);
    return <li key={n.id} className={`s${s} ${n.id === sel ? 'on' : ''}`} data-depth={Math.min(depth, 6)} style={{ '--d': depth } as React.CSSProperties}>{depth > 0 ? <Sticker on={!!n.done} size={22} label={`Done: ${n.text || 'this idea'}`} onToggle={() => onTick(n)} /> : <i className="maps-dot" aria-hidden />}{n.icon && <span aria-hidden>{n.icon}</span>}
      <textarea data-row={n.id} rows={1} maxLength={200} aria-label={depth ? `Idea, level ${depth}` : 'In the middle'} className={n.done ? 'strike' : ''} placeholder={depth ? 'New idea' : 'What is this about?'} value={n.text} onFocus={() => onSelect(n.id)} onChange={(e) => { const same = typed.current === n.id; typed.current = n.id; doc.commit(update(doc.root(), n.id, (x) => ({ ...x, text: e.target.value.replace(/\n/g, ' ') })), same); }} onKeyDown={(e) => key(e, n, i)} />
      {n.note && <small className="quiet">{n.note.slice(0, 90)}{n.note.length > 90 ? '…' : ''}</small>}</li>; })}</ul>
    <div className="maps-list-foot"><button type="button" className="btn" onClick={() => add(root.kids.length ? find(root, root.kids.at(-1)!.id)!.node.kids.length ? root : root.kids.at(-1)! : root)}>Add a line</button><p className="quiet small">Enter adds a line. Tab moves it in, Shift and Tab moves it out.</p></div></div>;
}

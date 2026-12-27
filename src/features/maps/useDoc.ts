import { useRef } from 'react';
import { getOne, patch } from '@/store/store';
import type { MapNode } from '@/store/schema';

/** Writes to one map, with its own undo and redo. Always reads the latest tree from the store. */
export function useDoc(id: string) {
  const past = useRef<MapNode[]>([]); const future = useRef<MapNode[]>([]);
  const root = () => getOne('maps', id)!.root;
  const write = (next: MapNode) => patch('maps', id, { root: next, title: next.text || 'Untitled map' });
  /** `quiet` folds the change into the previous step, as when naming a node that was just added. */
  const commit = (next: MapNode, quiet = false) => {
    if (next === root()) return false;
    if (!quiet) past.current = [...past.current.slice(-99), root()];
    future.current = []; write(next); return true;
  };
  const step = (from: typeof past, to: typeof past) => {
    const next = from.current.at(-1); if (!next) return;
    from.current = from.current.slice(0, -1); to.current = [...to.current, root()]; write(next);
  };
  return { root, commit, undo: () => step(past, future), redo: () => step(future, past), canUndo: !!past.current.length, canRedo: !!future.current.length };
}

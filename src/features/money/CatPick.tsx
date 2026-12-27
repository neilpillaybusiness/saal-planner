import { useMemo } from 'react';
import { useAll } from '@/store/store';
import type { Slot } from '@/store/schema';
import { IN_CATS, OUT_CATS, SAVINGS } from './money.logic';

/** A category keeps one dot colour everywhere. Built-in ones are spread out; typed ones are hashed. */
export function catSlot(cat: string): Slot {
  const at = OUT_CATS.indexOf(cat);
  const n = at >= 0 ? at : [...cat].reduce((a, c) => a + c.charCodeAt(0), 0);
  return ((n % 8) + 1) as Slot;
}

/** Default categories plus any the person has typed before. */
export function useCats(dir: 'in' | 'out') {
  const tx = useAll('tx');
  return useMemo(() => {
    const own = tx.filter((t) => t.dir === dir && t.cat !== SAVINGS).map((t) => t.cat);
    return [...new Set([...(dir === 'out' ? OUT_CATS : IN_CATS), ...own])];
  }, [tx, dir]);
}
export function CatInput({ value, onChange, options, id, required }: { value: string; onChange: (v: string) => void; options: string[]; id: string; required?: boolean }) {
  return <>
    <input className="input" list={id} value={value} required={required} onChange={(e) => onChange(e.target.value)} autoComplete="off" />
    <datalist id={id}>{options.map((c) => <option key={c} value={c} />)}</datalist>
  </>;
}

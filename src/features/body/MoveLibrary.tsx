import { useState } from 'react';
import { Block, Sheet } from '@/ui/kit';
import { Demo, Figure, keyAt } from './figure';
import { MOVES, type Move } from './moves';
import { POSES } from './poses';

export function MoveDetail({ move }: { move: Move }) {
  return (
    <>
      <div className="body-inner body-demo"><Demo id={move.id} /></div>
      <ul className="lines">{move.cues.map((c) => <li key={c}>{c}</li>)}</ul>
      <div><h3>Easier</h3><p>{move.easier}</p></div>
      <div><h3>Harder</h3><p>{move.harder}</p></div>
      <p className="quiet small">{[move.each && 'Done one side at a time.', move.needs && `Needs ${move.needs}.`, move.weighted && 'Needs dumbbells or a band.', move.stress.length && `Puts load on: ${move.stress.join(', ')}.`].filter(Boolean).join(' ')}</p>
    </>
  );
}

export function MoveLibrary() {
  const [open, setOpen] = useState<Move>(); const [all, setAll] = useState(false);
  const list = all ? MOVES : MOVES.slice(0, 12);
  return (
    <Block title="Move library" aside={`${MOVES.length} moves`}>
      <ul className="body-library">{list.map((m) => <li key={m.id}><button type="button" onClick={() => setOpen(m)}><Figure id={m.id} u={keyAt(m.id, POSES[m.id].pair[1])} label="" />{m.name}</button></li>)}</ul>
      <button type="button" className="btn body-showall" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${MOVES.length}`}</button>
      {open && <Sheet title={open.name} onClose={() => setOpen(undefined)}><MoveDetail move={open} /></Sheet>}
    </Block>
  );
}

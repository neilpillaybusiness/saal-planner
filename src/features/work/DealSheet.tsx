import { useState } from 'react';
import { FIRST, LAST, add, clampDay, today } from '@/lib/date';
import { act, del, put } from '@/store/store';
import type { Deal } from '@/store/schema';
import { Chip, Field, Num, Seg, Sheet } from '@/ui/kit';
import { DEAL_STAGES } from './work.logic';

export function DealSheet({ deal, onClose }: { deal?: Deal; onClose: () => void }) {
  const [d, setD] = useState({ name: deal?.name ?? '', stage: deal?.stage ?? ('lead' as Deal['stage']), value: deal?.value, next: deal?.next ?? '', nextDate: deal?.nextDate ?? '', note: deal?.note ?? '' });
  const [err, setErr] = useState('');
  const set = (p: Partial<typeof d>) => setD({ ...d, ...p });
  const save = () => {
    if (!d.name.trim()) return setErr('Type the person or company.');
    put('deals', { id: deal?.id, name: d.name.trim(), stage: d.stage, value: d.value, next: d.next || undefined, nextDate: d.nextDate || undefined, note: d.note || undefined });
    onClose();
  };
  return <Sheet title={deal ? 'Edit client' : 'Add client'} onClose={onClose} onSubmit={save}
    foot={<>{deal ? <button type="button" className="btn danger" onClick={() => { act(`Deleted ${deal.name}`, () => del('deals', deal.id)); onClose(); }}>Delete</button> : <span />}<button type="submit" className="btn main">{deal ? 'Save changes' : 'Add client'}</button></>}>
    <Field label="Person or company"><input className="input" value={d.name} onChange={(e) => set({ name: e.target.value })} /></Field>
    {err && <p className="work-err" role="alert">{err}</p>}
    <Seg label="Stage" value={d.stage} onChange={(stage) => set({ stage })} options={DEAL_STAGES.map((s) => ({ v: s.id, label: s.name }))} />
    <Field label="Worth"><Num value={d.value} onChange={(value) => set({ value })} min={0} /></Field>
    <Field label="Next step"><input className="input" value={d.next} onChange={(e) => set({ next: e.target.value })} placeholder="Send the quote" /></Field>
    <Field label="Do it on"><input className="input" type="date" min={FIRST} max={LAST} value={d.nextDate} onChange={(e) => set({ nextDate: e.target.value })} /></Field>
    <div className="row wrap" role="group" aria-label="Quick dates">{([['Today', 0], ['In 3 days', 3], ['Next week', 7]] as const).map(([l, n]) => <Chip key={l} on={d.nextDate === clampDay(add(today(), n))} onClick={() => set({ nextDate: clampDay(add(today(), n)) })}>{l}</Chip>)}</div>
    <Field label="Notes"><textarea className="input" value={d.note} onChange={(e) => set({ note: e.target.value })} /></Field>
  </Sheet>;
}

import { useState } from 'react';
import { FIRST, LAST, today, type ISO } from '@/lib/date';
import { act, del, put } from '@/store/store';
import type { Content } from '@/store/schema';
import { Chip, Field, Seg, Sheet } from '@/ui/kit';
import { CHANNELS, chars, GOALS, limitFor, STAGES, type Goal, type Stage } from './work.logic';

export function ContentSheet({ item, date, onClose }: { item?: Content; date?: ISO; onClose: () => void }) {
  const [d, setD] = useState({
    title: item?.title ?? '', channel: item?.channel ?? '', stage: item?.stage ?? ('idea' as Stage), date: item?.date ?? date ?? '',
    hook: item?.hook ?? '', body: item?.body ?? '', goal: item?.goal as Goal | undefined, result: item?.result ?? '',
  });
  const [err, setErr] = useState('');
  const set = (p: Partial<typeof d>) => setD({ ...d, ...p });
  const limit = limitFor(d.channel);
  const n = chars(d.body);
  const save = () => {
    if (!d.title.trim()) return setErr('Give it a title so you can find it on the board.');
    put('content', { id: item?.id, title: d.title.trim(), channel: d.channel.trim(), stage: d.stage, date: d.date || (d.stage === 'posted' ? today() : undefined), hook: d.hook || undefined, body: d.body || undefined, goal: d.goal, result: d.result || undefined });
    onClose();
  };
  return <Sheet title={item ? 'Edit post' : 'Add post'} onClose={onClose} onSubmit={save}
    foot={<>{item ? <button type="button" className="btn danger" onClick={() => { act('Deleted post', () => del('content', item.id)); onClose(); }}>Delete</button> : <span />}<button type="submit" className="btn main">{item ? 'Save changes' : 'Add post'}</button></>}>
    <Field label="Title"><input className="input" value={d.title} onChange={(e) => set({ title: e.target.value })} /></Field>
    {err && <p className="work-err" role="alert">{err}</p>}
    <Seg label="Stage" value={d.stage} onChange={(stage) => set({ stage })} options={STAGES.map((s) => ({ v: s.id, label: s.name }))} />
    <Field label="Channel"><input className="input" list="work-channels" value={d.channel} onChange={(e) => set({ channel: e.target.value })} autoComplete="off" /></Field>
    <datalist id="work-channels">{Object.keys(CHANNELS).map((c) => <option key={c} value={c} />)}</datalist>
    <Field label="Date"><input className="input" type="date" min={FIRST} max={LAST} value={d.date} onChange={(e) => set({ date: e.target.value })} /></Field>
    <div>
      <p className="small work-label">Goal</p>
      <div className="row wrap" role="group" aria-label="Goal">{GOALS.map((g) => <Chip key={g.id} on={d.goal === g.id} onClick={() => set({ goal: d.goal === g.id ? undefined : g.id })}><i className={`dot work-g-${g.id}`} />{g.name}</Chip>)}</div>
      {d.goal && <p className="quiet tiny">{GOALS.find((g) => g.id === d.goal)!.name} {GOALS.find((g) => g.id === d.goal)!.says}.</p>}
    </div>
    <Field label="Hook" hint="The first line, the one that stops the scroll."><input className="input" value={d.hook} onChange={(e) => set({ hook: e.target.value })} /></Field>
    <Field label="Body" hint={<span className={limit && n > limit ? 'work-err' : ''}>{limit ? (n > limit ? `${n - limit} characters over the ${limit} limit` : `${n} of ${limit} characters`) : `${n} characters`}</span>}><textarea className="input" value={d.body} onChange={(e) => set({ body: e.target.value })} /></Field>
    <Field label="How it did"><input className="input" value={d.result} onChange={(e) => set({ result: e.target.value })} placeholder="2,100 views, 3 enquiries" /></Field>
  </Sheet>;
}

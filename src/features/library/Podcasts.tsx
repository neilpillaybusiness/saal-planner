import { ListChecksIcon, MicrophoneIcon } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { short, today } from '@/lib/date';
import type { Pod } from '@/store/schema';
import { act, del, patch, put, say, useAll } from '@/store/store';
import { Blank, Block, Field, Num, Seg, Sheet } from '@/ui/kit';
import { pickShows, safeUrl, TOPICS, topicName, type Show } from './picks';

export function Podcasts() {
  const pods = useAll('pods'); const [edit, setEdit] = useState<Pod | 'new'>();
  const [shows, setShows] = useState<Show[] | 'error'>(); const [mins, setMins] = useState(45); const [topic, setTopic] = useState('');
  useEffect(() => { import('@/data/podcasts.json').then((m) => setShows(m.default as Show[]), () => setShows('error')); }, []);
  const queue = pods.filter((p) => p.status === 'queue').sort((a, b) => a.u - b.u);
  const heard = pods.filter((p) => p.status === 'done').sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  const listen = queue.find((p) => (p.mins ?? 0) <= mins) ?? queue[0];
  const suggest = Array.isArray(shows) ? pickShows(shows, topic, mins, pods.map((p) => p.show ?? p.title), 5) : [];
  const queueShow = (s: Show) => { put('pods', { title: s.show, show: s.show, mins: s.mins, status: 'queue' }); say(`${s.show} is in your queue`); };
  const open = (p: Pod) => { const u = safeUrl(p.url); return u ? <a className="btn" href={u} target="_blank" rel="noreferrer">Open<span className="sr"> {p.title} in a new tab</span></a> : null; };
  const row = (p: Pod) => <li key={p.id} className="lib-pod">
    <button type="button" className="lib-row" onClick={() => setEdit(p)}><span className="grow"><b>{p.title}</b>
      <span className="quiet small">{[p.show !== p.title && p.show, p.mins && `${p.mins} min`, p.date && `heard ${short(p.date)}`].filter(Boolean).join(', ')}</span>
      {p.note && <span className="small">{p.note}</span>}</span></button>
    {open(p)}
    {p.status === 'queue' && <button type="button" className="btn" onClick={() => setEdit({ ...p, status: 'done' })}>Listened<span className="sr"> to {p.title}</span></button>}
  </li>;
  return <div className="cols wide">
    <div>
      <Block title="Today's listen">
        <div className="field"><span>Time you have</span><Seg label="Minutes available" value={mins} onChange={setMins} options={[30, 45, 60, 180].map((v) => ({ v, label: v === 180 ? 'Plenty' : `${v} min` }))} /></div>
        {listen ? <ul className="lib-pods lib-next">{row(listen)}</ul> : suggest[0] ? <p className="lib-listen">Your queue is empty. Try <b>{suggest[0].show}</b>, about {suggest[0].mins} minutes. {suggest[0].why}</p> : null}
      </Block>
      <Block title="Queue" aside={<button type="button" className="link" onClick={() => setEdit('new')}>Add an episode</button>}>
        {queue.length ? <ul className="lib-pods">{queue.map(row)}</ul> : <Blank action={<button type="button" className="btn main" onClick={() => setEdit('new')}>Add an episode</button>}>Episodes you want to hear wait here, with their link and length.</Blank>}
      </Block>
      <Block title="Listened">{heard.length ? <ul className="lib-pods">{heard.map(row)}</ul> : <Blank>Once you mark something listened, it stays here with what you took from it.</Blank>}</Block>
    </div>
    <Block title="Shows to try" aside={`for ${mins === 180 ? 'any length' : `${mins} min`}`}>
      <Field label="Topic"><select className="input" value={topic} onChange={(e) => setTopic(e.target.value)}><option value="">Any topic</option>{TOPICS.filter((t) => Array.isArray(shows) && shows.some((s) => s.topic === t)).map((t) => <option key={t} value={t}>{topicName(t)}</option>)}</select></Field>
      {shows === 'error' ? <Blank>The show list did not load. Reload to try again.</Blank> : <ul className="lines">{suggest.map((s) => <li key={s.show} className="lib-show">
        <div className="grow"><b>{s.show}</b><p className="quiet small">{s.host}, {topicName(s.topic)}, about {s.mins} min</p><p className="small">{s.why}</p></div>
        <button type="button" className="btn" onClick={() => queueShow(s)}>Add to queue<span className="sr"> {s.show}</span></button></li>)}</ul>}
    </Block>
    {edit && <PodSheet pod={edit === 'new' ? undefined : edit} onClose={() => setEdit(undefined)} />}
  </div>;
}

function PodSheet({ pod, onClose }: { pod?: Pod; onClose: () => void }) {
  const [f, setF] = useState<Partial<Pod>>(pod ?? { title: '', status: 'queue' }); const [tried, setTried] = useState(false);
  const set = (p: Partial<Pod>) => setF((x) => ({ ...x, ...p }));
  const badUrl = !!f.url?.trim() && !safeUrl(f.url);
  const save = () => {
    if (!f.title?.trim() || badUrl) return setTried(true);
    const v = { ...f, title: f.title.trim(), url: safeUrl(f.url) ?? undefined, status: f.status ?? 'queue', date: f.status === 'done' ? (f.date ?? today()) : undefined };
    if (pod) patch('pods', pod.id, v); else put('pods', v);
    onClose();
  };
  return <Sheet title={pod ? 'Episode' : 'Add an episode'} onClose={onClose} onSubmit={save} foot={<>
    {pod ? <button type="button" className="btn danger" onClick={() => { act(`Deleted ${pod.title}`, () => del('pods', pod.id)); onClose(); }}>Delete</button> : <button type="button" className="btn" onClick={onClose}>Cancel</button>}
    <button type="submit" className="btn main">{pod ? 'Save' : 'Add episode'}</button>
  </>}>
    <Field label="Episode or show name" hint={tried && !f.title?.trim() ? <b role="alert">Give it a name.</b> : undefined}><input className="input" value={f.title ?? ''} autoFocus={!pod} onChange={(e) => set({ title: e.target.value })} /></Field>
    <Field label="Show"><input className="input" value={f.show ?? ''} onChange={(e) => set({ show: e.target.value })} /></Field>
    <Field label="Link" hint={badUrl ? <b role="alert">Links need to start with http:// or https://.</b> : 'Optional'}><input className="input" type="text" inputMode="url" value={f.url ?? ''} aria-invalid={badUrl} onChange={(e) => set({ url: e.target.value })} /></Field>
    <Field label="Length, minutes"><Num value={f.mins} min={1} max={600} step={1} onChange={(m) => set({ mins: m })} /></Field>
    <div className="field"><span>Status</span><Seg label="Status" value={f.status ?? 'queue'} onChange={(status) => set({ status })} options={[{ v: 'queue', label: 'In the queue' }, { v: 'done', label: 'Listened' }]} /></div>
    <Field label="What you took from it"><textarea className="input" value={f.note ?? ''} onChange={(e) => set({ note: e.target.value })} /></Field>
  </Sheet>;
}

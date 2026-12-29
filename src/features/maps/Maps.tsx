import { CopyIcon, LightbulbIcon, TrashIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { openAsk } from '@/ai/ask';
import { useAi } from '@/ai/config';
import { go, href, useRoute } from '@/lib/route';
import { act, del, put, uid, useAll } from '@/store/store';
import type { MapNode, MindMap } from '@/store/schema';
import { PageHead } from '@/ui/kit';
import Editor from './Editor';
import { layout, type Measure } from './layout';
import { useLive } from './live';
import { MapArt } from './MapArt';
import { useMeasure } from './measure';
import { copy, count, liveLinks, progress } from './ops';
import { PasteSheet } from './Sheets';
import { blank, fromGoals, starter, STARTERS, type Starter } from './starters';
import './maps.css';

const make = (root: MapNode) => put('maps', { title: root.text || 'Untitled map', root, layout: 'radial', order: Date.now() });
const create = (root: MapNode) => go('maps', make(root));

export default function Maps() {
  const id = useRoute()[1];
  return id ? <Editor id={id} /> : <Gallery />;
}

function Gallery() {
  const maps = useAll('maps'); const goals = useAll('goals'); const measure = useMeasure(); const ai = !!useAi().config; const [paste, setPaste] = useState(false); const [topic, setTopic] = useState(''); const [q, setQ] = useState('');
  const sorted = [...maps].sort((a, b) => b.u - a.u).filter((m) => !q.trim() || JSON.stringify(m.root).toLowerCase().includes(q.trim().toLowerCase())); const t = topic.trim();
  const draft = () => { const id = make(blank(t)); openAsk(`Draft a first version of this map about “${t}”: four to six main branches, each with two to four ideas under it.`, true, ['maps', id]); go('maps', id); };
  return (
    <div className="page maps-home">
      <PageHead title="Mind maps" sub="Get it out of your head, see how it hangs together, then turn it into to-dos and goals." />
      <form className="block lit maps-new" onSubmit={(e) => { e.preventDefault(); if (t) create(blank(t)); }}><label htmlFor="maps-topic" className="head">What is on your mind?</label>
        <div className="maps-new-line"><input id="maps-topic" className="input" maxLength={120} value={topic} placeholder="Moving house, a new project, a hard choice" onChange={(e) => setTopic(e.target.value)} />{ai && <button type="button" className="btn main big" disabled={!t} onClick={draft}><LightbulbIcon weight="fill" aria-hidden />Draft it for me</button>}<button className={`btn big ${ai ? '' : 'main'}`} disabled={!t}>Start with this</button></div>
        <div className="row wrap"><button type="button" className="btn bare" onClick={() => setPaste(true)}>Paste a list instead</button>{goals.length > 0 && <button type="button" className="btn bare" onClick={() => { const g = fromGoals(); if (g) create(g); }}>Map the goals I have</button>}</div></form>
      {maps.length > 0 && <section className="maps-part"><div className="row spread"><h2>Your maps</h2>{maps.length > 5 && <input className="input maps-search" type="search" aria-label="Find a map" placeholder="Find a map" value={q} onChange={(e) => setQ(e.target.value)} />}</div><ul className="maps-list" aria-label="Your maps">{sorted.map((m) => <Thumb key={m.id} map={m} measure={measure} />)}</ul>{!sorted.length && <p className="quiet">No map mentions “{q.trim()}”.</p>}</section>}
      <section className="maps-part"><h2>{maps.length ? 'Or start from a shape' : 'Start from a shape'}</h2><ul className="maps-list maps-shapes" aria-label="Shapes to start from">{STARTERS.map((s) => <Shape key={s.id} s={s} measure={measure} />)}</ul></section>
      {paste && <PasteSheet title="New map from a list" action="Make the map" onDone={create} onClose={() => setPaste(false)} />}
    </div>
  );
}
function Shape({ s, measure }: { s: Starter; measure: Measure }) {
  const laid = useMemo(() => layout(starter(s), 'radial', measure), [s, measure]);
  return <li className="block"><button type="button" onClick={() => create(starter(s))}><span className="maps-thumb"><MapArt nodes={laid.nodes} box={laid.bounds} label="" /></span><span className="maps-title">{s.name}</span><span className="quiet small">{s.hint}</span></button></li>;
}
function Thumb({ map, measure }: { map: MindMap; measure: Measure }) {
  const live = useLive(map.root); const mode = map.layout === 'list' ? 'radial' : map.layout; const laid = useMemo(() => layout(live, mode, measure), [live, mode, measure]);
  const n = count(live); const p = progress(live);
  return (
    <li className="block">
      <a href={href('maps', map.id)}>
        <span className="maps-thumb"><MapArt nodes={laid.nodes} links={liveLinks(live)} box={laid.bounds} label={`Picture of ${map.title}`} /></span>
        <h3 className="maps-title">{map.title}</h3>
      </a>
      <span className="row spread"><span className="quiet small fig">{n} {n === 1 ? 'idea' : 'ideas'}{p?.done ? `, ${p.done} of ${p.all} done` : ''}</span><span className="row">
        <button type="button" className="btn icon bare" aria-label={`Copy ${map.title}`} onClick={() => act(`Copied ${map.title}`, () => { const root = copy(map.root, uid); make({ ...root, text: `${root.text} copy` }); })}><CopyIcon size={18} weight="bold" /></button>
        <button type="button" className="btn icon bare" aria-label={`Delete ${map.title}`} onClick={() => act(`Deleted ${map.title}`, () => del('maps', map.id))}><TrashIcon size={18} weight="bold" /></button></span></span>
    </li>
  );
}

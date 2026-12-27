import { TrashIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { go, href, useRoute } from '@/lib/route';
import { act, del, put, useAll } from '@/store/store';
import type { MapNode, MindMap } from '@/store/schema';
import { Blank, Block, PageHead } from '@/ui/kit';
import Editor from './Editor';
import { layout, type Measure } from './layout';
import { MapArt } from './MapArt';
import { useMeasure } from './measure';
import { count } from './ops';
import { PasteSheet } from './Sheets';
import { starter, STARTERS } from './starters';
import './maps.css';

const create = (root: MapNode) => go('maps', put('maps', { title: root.text, root, layout: 'radial', order: Date.now() }));

export default function Maps() {
  const id = useRoute()[1];
  return id ? <Editor id={id} /> : <List />;
}

function List() {
  const maps = useAll('maps'); const measure = useMeasure(); const [paste, setPaste] = useState(false);
  const sorted = [...maps].sort((a, b) => b.order - a.order);
  return (
    <div className="page">
      <PageHead title="Mind maps" sub="Get it out of your head, then turn the useful branches into tasks or goals." />
      <Block title="Start a map">
        <div className="row wrap">
          {STARTERS.map((s) => <button type="button" key={s.id} className={`btn ${s.id === 'blank' ? 'main' : ''}`} onClick={() => create(starter(s.id))}>{s.name}</button>)}
          <button type="button" className="btn bare" onClick={() => setPaste(true)}>Paste an outline</button>
        </div>
      </Block>
      {!sorted.length ? <div className="block"><Blank action={<button type="button" className="btn" onClick={() => create(starter('year'))}>Map my year</button>}>Your maps are listed here, each with a small picture of itself.</Blank></div>
        : <ul className="maps-list" aria-label="Your maps">{sorted.map((m) => <Thumb key={m.id} map={m} measure={measure} />)}</ul>}
      {paste && <PasteSheet title="New map from an outline" action="Make the map" onDone={create} onClose={() => setPaste(false)} />}
    </div>
  );
}

function Thumb({ map, measure }: { map: MindMap; measure: Measure }) {
  const laid = useMemo(() => layout(map.root, map.layout, measure), [map.root, map.layout, measure]);
  const n = count(map.root);
  return (
    <li className="block">
      <a href={href('maps', map.id)}>
        <span className="maps-thumb"><MapArt nodes={laid.nodes} box={laid.bounds} label={`Picture of ${map.title}`} /></span>
        <h2 className="maps-title">{map.title}</h2>
      </a>
      <span className="row spread"><span className="quiet small fig">{n} {n === 1 ? 'branch' : 'branches'}</span>
        <button type="button" className="btn icon bare" aria-label={`Delete ${map.title}`} onClick={() => act(`Deleted ${map.title}`, () => del('maps', map.id))}><TrashIcon size={18} weight="bold" /></button></span>
    </li>
  );
}

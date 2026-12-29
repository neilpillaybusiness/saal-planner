import { useState } from 'react';
import { today, year } from '@/lib/date';
import { put, say, uid } from '@/store/store';
import { AREAS, type Area, type MapNode } from '@/store/schema';
import { Field, Sheet } from '@/ui/kit';
import { download, fileName, toPng, toSvg } from './exporting';
import type { Bounds } from './layout';
import { fromOutline, toOutline } from './outline';

export function ExportSheet({ root, world, box, onClose }: { root: MapNode; world: SVGGElement; box: Bounds; onClose: () => void }) {
  const [busy, setBusy] = useState(''); const [error, setError] = useState('');
  const picture = async (kind: 'png' | 'svg') => {
    setBusy(kind); setError('');
    try {
      const svg = await toSvg(world, box);
      download(fileName(root.text, kind), kind === 'svg' ? new Blob([svg], { type: 'image/svg+xml' }) : await toPng(svg, box));
    } catch (e) { console.error(e); setError('The picture could not be made. Try the other format, or copy the outline.'); }
    setBusy('');
  };
  const text = toOutline(root);
  return (
    <Sheet title="Export" onClose={onClose}>
      <div className="row wrap">
        <button type="button" className="btn main" disabled={!!busy} onClick={() => void picture('png')}>{busy === 'png' ? 'Making the image' : 'Download PNG'}</button>
        <button type="button" className="btn" disabled={!!busy} onClick={() => void picture('svg')}>{busy === 'svg' ? 'Making the file' : 'Download SVG'}</button>
      </div>
      {error && <p role="alert" className="maps-error">{error}</p>}
      <Field label="Text outline"><textarea className="input maps-outline" readOnly value={text} rows={10} /></Field>
      <div className="row wrap">
        <button type="button" className="btn" onClick={() => void navigator.clipboard.writeText(text).then(() => say('Outline copied'), () => setError('Copying was blocked. Select the text and copy it by hand.'))}>Copy outline</button>
        <button type="button" className="btn" onClick={() => download(fileName(root.text, 'txt'), new Blob([text], { type: 'text/plain' }))}>Download text</button>
      </div>
    </Sheet>
  );
}

export function PasteSheet({ title, action, onDone, onClose }: { title: string; action: string; onDone: (tree: MapNode) => void; onClose: () => void }) {
  const [text, setText] = useState(''); const tree = fromOutline(text, uid);
  return (
    <Sheet title={title} onClose={onClose} onSubmit={() => { if (tree) { onDone(tree); onClose(); } }} foot={<><button type="button" className="btn bare" onClick={onClose}>Cancel</button><button type="submit" className="btn main" disabled={!tree}>{action}</button></>}>
      <Field label="Outline" hint="One idea a line. Indent with spaces or tabs to put it under the line above."><textarea className="input maps-outline" rows={12} value={text} onChange={(e) => setText(e.target.value)} autoFocus /></Field>
    </Sheet>
  );
}

export function GoalFromSheet({ node, onAdd, onClose }: { node: MapNode; onAdd: (add: () => string) => void; onClose: () => void }) {
  const [area, setArea] = useState<Area>('growth');
  const add = () => {
    onAdd(() => put('goals', { title: node.text, area, year: year(today()), steps: node.kids.filter((k) => k.text).map((k) => ({ id: uid(), text: k.text, done: k.done })), order: Date.now() }));
    onClose();
  };
  return (
    <Sheet title="Turn into a goal" onClose={onClose} onSubmit={add} foot={<><button type="button" className="btn bare" onClick={onClose}>Cancel</button><button type="submit" className="btn main" disabled={!node.text}>Add goal</button></>}>
      <p><strong>{node.text}</strong> becomes a goal for {year(today())}{node.kids.length ? `, with its ${node.kids.length} branches as steps` : ''}.</p>
      <Field label="Area"><select className="input" value={area} onChange={(e) => setArea(e.target.value as Area)}>{AREAS.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
    </Sheet>
  );
}

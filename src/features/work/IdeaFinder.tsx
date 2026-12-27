import { useEffect, useState } from 'react';
import { put, say } from '@/store/store';
import { Block, Seg } from '@/ui/kit';
import { blanks, fill, GOALS, pickIdeas, type Goal, type Idea } from './work.logic';

export function IdeaFinder() {
  const [all, setAll] = useState<Idea[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [goal, setGoal] = useState<Goal>('reach');
  const [kind, setKind] = useState('');
  const [page, setPage] = useState(0);
  const load = () => { setFailed(false); import('@/data/ideas.json').then((m) => setAll(m.default as Idea[])).catch(() => setFailed(true)); };
  useEffect(load, []);
  const kinds = [...new Set((all ?? []).map((i) => i.kind))].sort();
  const shown = pickIdeas(all ?? [], goal, kind, page);
  return <Block title="Idea finder">
    <div className="work-finder">
      <Seg label="Goal" value={goal} onChange={(g) => { setGoal(g); setPage(0); }} options={GOALS.map((g) => ({ v: g.id, label: g.name }))} />
      <label><span className="sr">Kind of post</span><select className="input" value={kind} onChange={(e) => { setKind(e.target.value); setPage(0); }}><option value="">Any kind</option>{kinds.map((k) => <option key={k} value={k}>{k[0].toUpperCase() + k.slice(1)}</option>)}</select></label>
      <button type="button" className="btn" disabled={!all} onClick={() => setPage(page + 1)}>Others</button>
    </div>
    <p className="quiet small work-says">{GOALS.find((g) => g.id === goal)!.name} {GOALS.find((g) => g.id === goal)!.says}.</p>
    {failed ? <p role="alert">The ideas did not load. <button type="button" className="link" onClick={load}>Try again</button></p>
      : !all ? <p className="quiet" role="status">Loading ideas</p>
        : <ul className="work-ideas">{shown.map((i) => <IdeaRow key={i.title} idea={i} />)}</ul>}
  </Block>;
}

function IdeaRow({ idea }: { idea: Idea }) {
  const [values, setValues] = useState<Record<number, string>>({});
  const save = () => {
    put('content', { title: fill(idea.title, values), channel: '', stage: 'idea', goal: idea.goal, body: idea.how });
    say('Saved to Idea on the board');
    setValues({});
  };
  return <li>
    <div className="grow">
      <p className="work-idea">{blanks(idea.title).map((p, i) => (i % 2
        ? <input key={i} className="work-blank" aria-label={p} placeholder={p} size={Math.max(6, (values[i] || p).length + 1)} value={values[i] ?? ''} onChange={(e) => setValues({ ...values, [i]: e.target.value })} />
        : <span key={i}>{p}</span>))}</p>
      <p className="quiet small">{idea.how} <span className="fig tiny work-kind">{idea.kind}</span></p>
    </div>
    <button type="button" className="btn" onClick={save}>Save as idea</button>
  </li>;
}

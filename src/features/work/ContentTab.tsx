import { PlusIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { today, type ISO } from '@/lib/date';
import { useAll } from '@/store/store';
import type { Content } from '@/store/schema';
import { Blank, Block } from '@/ui/kit';
import { Board } from './Board';
import { ContentSheet } from './ContentSheet';
import { IdeaFinder } from './IdeaFinder';
import { Strip } from './Strip';
import { balance, GOALS, MIX } from './work.logic';

export function ContentTab() {
  const items = useAll('content');
  const [edit, setEdit] = useState<Content | { date?: ISO } | null>(null);
  const b = balance(items);
  const add = <button type="button" className="btn main" onClick={() => setEdit({})}><PlusIcon weight="bold" aria-hidden />Add post</button>;
  return <>
    <Block title="Next four weeks" aside={add}>
      <Strip items={items} from={today()} onOpen={setEdit} />
      <div className="work-balance">
        {b.n > 0 && <>
          <div className="work-mix" aria-hidden="true">{GOALS.filter((g) => b.count[g.id]).map((g) => <i key={g.id} className={`work-g-${g.id}`} style={{ flexGrow: b.count[g.id] }} />)}</div>
          <ul className="work-mix-key fig tiny">{GOALS.map((g) => <li key={g.id}><i className={`dot work-g-${g.id}`} />{g.name} {Math.round((b.count[g.id] / b.n) * 100)}% <span className="quiet">aim {MIX[g.id] * 100}%</span></li>)}</ul>
        </>}
        <p><strong>{b.line}</strong> {b.nudge}</p>
      </div>
    </Block>
    <Block title="Board">
      {items.length ? <Board items={items} onOpen={setEdit} /> : <Blank action={add}>Posts move from idea to draft, ready and posted. Start with one below, or pick from the idea finder.</Blank>}
    </Block>
    <IdeaFinder />
    {edit && <ContentSheet item={'id' in edit ? edit : undefined} date={'id' in edit ? undefined : edit.date} onClose={() => setEdit(null)} />}
  </>;
}

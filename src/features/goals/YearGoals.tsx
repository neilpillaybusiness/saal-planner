import { CheckIcon, PlusIcon } from '@phosphor-icons/react';
import { useState, type ReactNode } from 'react';
import { YEAR } from '@/brand';
import { dom, mon3, month, today, year as yearOf } from '@/lib/date';
import { getAll, useAll, useSettings } from '@/store/store';
import { Blank, PageHead, Seg } from '@/ui/kit';
import { GoalItem } from './GoalItem';
import { GoalSheet } from './GoalSheet';
import { quarters, type G } from './goals.logic';
import { TemplateSheet } from './TemplateSheet';

const Q = ['Jan to Mar', 'Apr to Jun', 'Jul to Sep', 'Oct to Dec'];

export function YearGoals({ nav }: { nav: ReactNode }) {
  const all = useAll('goals') as G[]; const s = useSettings();
  const now = today(); const year = YEAR;
  const [edit, setEdit] = useState<G | 'new'>(); const [picking, setPicking] = useState(false);
  const goals = all.filter((g) => g.year === year).sort((a, b) => a.order - b.order);
  const open = goals.filter((g) => !g.done); const done = goals.filter((g) => g.done);
  const q = quarters(goals, year); const thisQ = year === yearOf(now) ? Math.floor((month(now) - 1) / 3) : -1;
  const template = <button type="button" className="btn" onClick={() => setPicking(true)}>From a template</button>;
  return (
    <section id="year" aria-label={`Goals for ${year}`} className="goals-year">
      <PageHead title={`Goals for ${year}`}>
        {nav}
        {!!goals.length && template}
        <button type="button" className="btn main" onClick={() => setEdit('new')}><PlusIcon weight="bold" aria-hidden />New goal</button>
      </PageHead>
      {!goals.length ? <div className="block"><Blank action={template}>What you want to have done by the end of {year} goes here, broken into steps small enough to start. Write one with New goal, or start from a template.</Blank></div> : <>
        {!!open.length && <div className="goals-list">{open.map((g) => <GoalItem key={g.id} g={g} onEdit={() => setEdit(g)} />)}</div>}
        <ol className="block goals-quarters" aria-label="Due dates by quarter">{q.map((list, i) => <li key={Q[i]} data-now={i === thisQ || undefined}>
          <h2 className="fig">{Q[i]}{i === thisQ && <span> now</span>}</h2>
          <ul>{list.map((g) => <li key={g.id} data-done={!!g.done || undefined}>
            <i aria-hidden>{!!g.done && <CheckIcon size={9} weight="bold" />}</i>
            <a href={`#goal-${g.id}`} onClick={(e) => { e.preventDefault(); const el = document.getElementById(`goal-${g.id}`); el?.closest('details')?.setAttribute('open', ''); el?.scrollIntoView({ block: 'center' }); }}><span className={g.done ? 'strike' : ''}>{g.title}</span><small className="fig">{dom(g.due!)} {mon3(month(g.due!))}{g.done ? ', done' : ''}</small></a>
          </li>)}</ul>
          {!list.length && <p className="tiny quiet">Nothing due</p>}
        </li>)}</ol>
        {!!done.length && <details className="goals-fold"><summary>Done ({done.length})</summary><div className="goals-list">{done.map((g) => <GoalItem key={g.id} g={g} onEdit={() => setEdit(g)} />)}</div></details>}
      </>}
      {edit && <GoalSheet goal={edit === 'new' ? undefined : edit} year={year} onClose={() => setEdit(undefined)} />}
      {picking && <TemplateSheet year={year} start={s.focusArea ?? 'body'} onClose={() => setPicking(false)} />}
    </section>
  );
}

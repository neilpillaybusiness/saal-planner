import { ArrowLeftIcon, ListChecksIcon, PlusIcon, PushPinIcon, TrashIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { FIRST, clampDay, relative, toISO, today } from '@/lib/date';
import { go, href, useRoute } from '@/lib/route';
import type { Note } from '@/store/schema';
import { act, del, getAll, getOne, patch, put, useAll } from '@/store/store';
import { Blank, Block, PageHead } from '@/ui/kit';
import { Saved, useDraft } from './draft';
import { NoteSteps } from './NoteSteps';
import './notes.css';

const titleOf = (n: Note) => n.title.trim() || n.body.trim().split('\n')[0]?.slice(0, 60) || 'Untitled note';

function newNote() {
  const spare = getAll('notes').find((n) => !n.title.trim() && !n.body.trim());
  go('notes', spare?.id ?? put('notes', { title: '', body: '', made: Date.now() }));
}

export default function Notes() {
  const [, id] = useRoute(); const notes = useAll('notes'); const [q, setQ] = useState('');
  const sorted = [...notes].sort((a, b) => (b.pinned ?? 0) - (a.pinned ?? 0) || b.u - a.u);
  const needle = q.trim().toLowerCase();
  const shown = needle ? sorted.filter((n) => `${n.title} ${n.body}`.toLowerCase().includes(needle)) : sorted;
  const open = notes.find((n) => n.id === id); const current = open ?? sorted[0];
  return <div className="page">
    <div className={open ? 'notes-head notes-open' : 'notes-head'}>
      <PageHead title="Notes"><button type="button" className="btn main" onClick={newNote}><PlusIcon weight="bold" aria-hidden />Add note</button></PageHead>
    </div>
    {!notes.length ? <Block title="Your notes"><Blank action={<button type="button" className="btn" onClick={newNote}>Add a note</button>}>Meeting notes, lists, half ideas. Any note can be turned into tasks.</Blank></Block>
      : <div className={open ? 'notes notes-open' : 'notes'}>
        <nav className="block notes-list" aria-label="Your notes">
          <label><span className="sr">Search notes</span><input className="input" type="search" placeholder="Search notes" value={q} onChange={(e) => setQ(e.target.value)} /></label>
          {shown.length ? <ul className="lines">{shown.map((n) => <li key={n.id}>
            <a href={href('notes', n.id)} aria-current={current?.id === n.id ? 'true' : undefined}>
              <b>{n.pinned && <PushPinIcon weight="fill" aria-label="Pinned" />}{titleOf(n)}</b>
              <span className="quiet small"><time>{(toISO(new Date(n.u)) < FIRST ? 'Before the year' : relative(clampDay(toISO(new Date(n.u))), today()))}</time> {n.body.trim().replace(/\s+/g, ' ').slice(0, 80)}</span>
            </a></li>)}</ul> : <Blank>No note mentions “{q.trim()}”.</Blank>}
        </nav>
        {current && <Editor key={current.id} note={current} />}
      </div>}
  </div>;
}

function Editor({ note }: { note: Note }) {
  const save = (p: Partial<Note>) => { if (getOne('notes', note.id)) patch('notes', note.id, p); };
  const title = useDraft(note.title, (v) => save({ title: v }));
  const body = useDraft(note.body, (v) => save({ body: v }));
  const [steps, setSteps] = useState(false);
  const remove = () => { title.commit(); body.commit(); act(`Deleted ${titleOf({ ...note, title: title.text, body: body.text })}`, () => del('notes', note.id)); go('notes'); };
  return <article className="block notes-editor" aria-label="Open note" data-steps={steps || undefined}>
    <div className="notes-write">
    <a className="btn bare notes-back" href={href('notes')}><ArrowLeftIcon weight="bold" aria-hidden />All notes</a>
    <label><span className="sr">Title</span><input className="input line notes-title" placeholder="Title" value={title.text} onChange={(e) => title.change(e.target.value)} onBlur={title.commit} /></label>
    <label><span className="sr">Note</span><textarea className="input notes-body" placeholder="Start writing. Lines like “- call the bank” or “need to book tickets by Friday” can become tasks." value={body.text} onChange={(e) => body.change(e.target.value)} onBlur={body.commit} /></label>
    <Saved state={title.state === 'typing' || body.state === 'typing' ? 'typing' : title.state === 'saved' || body.state === 'saved' ? 'saved' : 'idle'} />
    <div className="row wrap">
      <button type="button" className="btn main" disabled={!body.text.trim()} aria-expanded={steps} onClick={() => setSteps(!steps)}><ListChecksIcon weight="bold" aria-hidden />Turn into next steps</button>
      <button type="button" className="btn" aria-pressed={!!note.pinned} onClick={() => save({ pinned: note.pinned ? undefined : 1 })}><PushPinIcon weight={note.pinned ? 'fill' : 'bold'} aria-hidden />{note.pinned ? 'Unpin' : 'Pin'}</button>
      <button type="button" className="btn bare" onClick={remove}><TrashIcon weight="bold" aria-hidden />Delete</button>
    </div>
    </div>
    {steps && <NoteSteps body={body.text} title={titleOf({ ...note, title: title.text, body: body.text })} onDone={() => setSteps(false)} />}
  </article>;
}

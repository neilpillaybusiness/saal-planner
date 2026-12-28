import { DownloadSimpleIcon, PlusIcon, TrashIcon, UploadSimpleIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { parseICS, toICS } from '@/lib/ics';
import { YEAR } from '@/brand';
import { HOLIDAY_SETS } from '@/data/holidays';
import { FIRST, LAST, today } from '@/lib/date';
import type { Cat, Slot } from '@/store/schema';
import { act, del, getAll, patch, put, say, setSettings, useAll, useSettings } from '@/store/store';
import { Field, Sheet } from '@/ui/kit';
import { catFor, sortCats } from './common';
import { Feeds } from './Feeds';

const SLOTS: Slot[] = [1, 2, 3, 4, 5, 6, 7, 8];
const COLOURS = ['tomato', 'marigold', 'leaf', 'cobalt', 'aqua', 'violet', 'pink', 'tangerine'];

export function CalendarsSheet({ onClose }: { onClose: () => void }) {
  const cats = sortCats(useAll('cats')); const settings = useSettings();
  const [into_, setInto] = useState<string>(); const into = cats.some((c) => c.id === into_) ? into_! : catFor(cats)?.id ?? 'me';
  const [open, setOpen] = useState<string>();
  const [problem, setProblem] = useState('');

  const addCat = () => {
    const used = new Set(cats.map((c) => c.slot));
    setOpen(put('cats', { name: 'New category', slot: SLOTS.find((s) => !used.has(s)) ?? 1, order: (cats[cats.length - 1]?.order ?? 0) + 1 }));
  };
  const removeCat = (c: Cat) => {
    const next = cats.find((x) => x.id !== c.id)!;
    act(`Deleted ${c.name}. Its events moved to ${next.name}`, () => {
      for (const e of getAll('events')) if (e.cat === c.id) patch('events', e.id, { cat: next.id });
      for (const f of getAll('feeds')) if (f.cat === c.id) patch('feeds', f.id, { cat: next.id });
      del('cats', c.id);
    });
  };
  const importFile = async (file: File) => {
    setProblem('');
    try {
      if (file.size > 5_000_000) throw new Error('That file is over 5 MB. Export a shorter date range and try again.');
      const all = parseICS(await file.text(), into); const list = all.filter((e) => e.repeat || (e.endDate ?? e.date) >= FIRST && e.date <= LAST); if (all.length && !list.length) throw new Error(`Nothing in that file falls in ${YEAR}.`);
      if (!list.length) throw new Error('No events found in that file. Choose a calendar file that ends in .ics.');
      act(`Imported ${list.length} ${list.length === 1 ? 'event' : 'events'}${all.length > list.length ? `. ${all.length - list.length} outside ${YEAR} left out` : ''}`, () => { for (const e of list) put('events', e); });
    } catch (e) { setProblem(e instanceof Error ? e.message : 'That file could not be read.'); }
  };
  const exportFile = () => {
    const own = getAll('events').filter((e) => !e.feed);
    if (!own.length) return say('There are no events of your own to export yet.');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([toICS(own, 'Saal')], { type: 'text/calendar' }));
    a.download = `saal-${today()}.ics`; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };

  return (
    <Sheet title="Calendars" onClose={onClose}>
      <Field label={`Public holidays in ${YEAR}`} hint="Dates marked expected depend on the moon being sighted."><select className="input" value={settings.holidays ?? ''} onChange={(e) => setSettings({ holidays: e.target.value })}>{HOLIDAY_SETS.map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}</select></Field>
      <section className="block">
        <header><h2>Categories</h2></header>
        <ul className="lines">{cats.map((c) => (
          <li key={c.id} className="cal-cat">
            <div className="row">
              <button type="button" className={`cal-swatch s${c.slot}`} aria-expanded={open === c.id} aria-label={`Colour of ${c.name}`} onClick={() => setOpen(open === c.id ? undefined : c.id)} />
              <input className="input line grow" aria-label={`Name of ${c.name}`} defaultValue={c.name} key={c.name} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== c.name) patch('cats', c.id, { name: v }); else e.target.value = c.name; }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
              <button type="button" className="btn icon bare" aria-label={`Delete ${c.name}`} disabled={cats.length < 2} onClick={() => removeCat(c)}><TrashIcon weight="bold" /></button>
            </div>
            {open === c.id && <div className="cal-swatches" role="radiogroup" aria-label={`Colour of ${c.name}`}>
              {SLOTS.map((s) => <button type="button" key={s} role="radio" aria-checked={c.slot === s} aria-label={COLOURS[s - 1]} title={COLOURS[s - 1]} className={`cal-swatch s${s}`} onClick={() => patch('cats', c.id, { slot: s })} />)}
            </div>}
          </li>
        ))}</ul>
        <button type="button" className="btn" onClick={addCat}><PlusIcon weight="bold" aria-hidden />Add category</button>
      </section>
      <section className="block">
        <header><h2>Import and export</h2></header>
        <div className="stack">
          <Field label="Import into"><select className="input" value={into} onChange={(e) => setInto(e.target.value)}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
          <div className="row wrap">
            <label className="btn cal-file"><UploadSimpleIcon weight="bold" aria-hidden />Import .ics file<input type="file" className="sr" accept=".ics,text/calendar" onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ''; }} /></label>
            <button type="button" className="btn" onClick={exportFile}><DownloadSimpleIcon weight="bold" aria-hidden />Export .ics</button>
          </div>
          {problem && <p className="cal-problem" role="alert">{problem}</p>}
        </div>
      </section>
      <Feeds />
    </Sheet>
  );
}

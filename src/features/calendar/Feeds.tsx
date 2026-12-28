import { clock, short, toISO, FIRST, LAST } from '@/lib/date';
import { ArrowsClockwiseIcon, TrashIcon } from '@phosphor-icons/react';
import { useState } from 'react';
import { parseICS } from '@/lib/ics';
import type { Feed } from '@/store/schema';
import { useSettings, act, del, getAll, getOne, patch, put, uid, useAll } from '@/store/store';
import { fetchFeed } from '@/store/sync';
import { Field } from '@/ui/kit';
import { catFor, sortCats } from './common';

const NO_SERVER = 'Could not fetch that calendar. Subscriptions need the self-hosted server, and the link must be a public .ics address. You can still import a downloaded .ics file above.';
/** Replaces everything a feed gave us with what it says now. */
async function refresh(feed: Feed) {
  const text = await fetchFeed(feed.url);
  if (!/BEGIN:VCALENDAR/i.test(text)) throw new Error('not a calendar');
  const next = parseICS(text, feed.cat, feed.id).filter((e) => e.repeat || ((e.endDate ?? e.date) >= FIRST && e.date <= LAST)).map((e) => ({ ...e, id: `${feed.id}-${e.id}` }));
  const keep = new Set(next.map((e) => e.id));
  for (const e of getAll('events')) if (e.feed === feed.id && !keep.has(e.id)) del('events', e.id);
  const same = (a: object, b: object) => JSON.stringify(Object.entries({ ...a, u: 0 }).sort()) === JSON.stringify(Object.entries({ ...b, u: 0 }).sort());
  for (const e of next) { const old = getOne('events', e.id); if (!old || !same(old, e)) put('events', e); }
  patch('feeds', feed.id, { synced: Date.now() });
  return next.length;
}

export function Feeds() {
  const feeds = useAll('feeds'); const cats = sortCats(useAll('cats'));
  const [name, setName] = useState(''); const [url, setUrl] = useState(''); const [cat_, setCat] = useState<string>(); const cat = cats.some((c) => c.id === cat_) ? cat_! : catFor(cats)?.id ?? 'me'; const { h24 } = useSettings();
  const [busy, setBusy] = useState<string>(); const [status, setStatus] = useState<{ text: string; bad?: boolean }>();

  const run = async (feed: Feed) => {
    setBusy(feed.id); setStatus(undefined);
    try { const n = await refresh(feed); setStatus({ text: `${feed.name}: ${n} events.` }); }
    catch (e) { console.warn(e); setStatus({ text: e instanceof Error && e.name !== 'TypeError' && e.message ? e.message : NO_SERVER, bad: true }); }
    finally { setBusy(undefined); }
  };
  const subscribe = () => {
    const link = url.trim().replace(/^webcal:/i, 'https:');
    if (!/^https?:\/\/\S+$/i.test(link)) return setStatus({ text: 'Paste a link that starts with https:// or webcal://.', bad: true });
    const feed = { id: uid(), name: name.trim() || new URL(link).hostname, url: link, cat };
    put('feeds', feed); setName(''); setUrl(''); void run({ ...feed, u: 0 });
  };
  const remove = (f: Feed) => act(`Removed ${f.name}`, () => { for (const e of getAll('events')) if (e.feed === f.id) del('events', e.id); del('feeds', f.id); });

  return (
    <section className="block">
      <header><h2>Subscribed calendars</h2></header>
      <div className="stack">
        {feeds.length ? <ul className="lines">{feeds.map((f) => (
          <li key={f.id}>
            <span className="grow"><b>{f.name}</b><span className="cal-sub quiet tiny">{f.synced ? `Updated ${short(toISO(new Date(f.synced)))} at ${clock(new Date(f.synced).getHours() * 60 + new Date(f.synced).getMinutes(), h24)}` : 'Not fetched yet'}</span></span>
            <button type="button" className="btn icon bare" aria-label={`Refresh ${f.name}`} disabled={busy === f.id} aria-busy={busy === f.id} onClick={() => void run(f)}><ArrowsClockwiseIcon weight="bold" /></button>
            <button type="button" className="btn icon bare" aria-label={`Remove ${f.name}`} onClick={() => remove(f)}><TrashIcon weight="bold" /></button>
          </li>
        ))}</ul> : <p className="quiet small">Follow a holiday or team calendar by its .ics link. Its events show here and cannot be edited. This needs the self-hosted server.</p>}
        <Field label="Link"><input className="input" type="url" inputMode="url" value={url} placeholder="https://…/calendar.ics" onChange={(e) => setUrl(e.target.value)} /></Field>
        <div className="cal-pair">
          <Field label="Name"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Category"><select className="input" value={cat} onChange={(e) => setCat(e.target.value)}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>
        </div>
        <button type="button" className="btn" disabled={!!busy} onClick={subscribe}>{busy ? 'Fetching' : 'Subscribe'}</button>
        <p role="status" className={status?.bad ? 'cal-problem' : 'small'}>{status?.text}</p>
      </div>
    </section>
  );
}

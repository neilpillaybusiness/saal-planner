import { create } from 'zustand';
import { YEAR } from '@/brand';
import { countUse, getAi, KEYLIKE, usedToday, type AiConfig } from './config';
import { check, cleanQuestions, cleanText, needsQuestions, titleOf, unrelated, type Item, type Question } from './guard';
import { AiError, freshen, turn, type Call, type Input, type Result } from './providers';
import { ask, look, offer, propose, SYSTEM, TOOLS } from './tools';
import { addItems, briefing, lookAt, passed, present, world } from './world';

export type Message = { id: number } & ({ who: 'you' | 'ai' | 'note'; text: string } | { who: 'ask'; questions: Question[]; answers?: string[] } | { who: 'preview'; summary: string; items: Item[]; left: { title: string; why: string }[]; notes: string[]; state: 'open' | 'added' | 'closed'});
interface State { messages: Message[]; busy: boolean; /** what it is doing, in plain words */ doing?: string; error?: { text: string; kind: AiError['kind'] | 'cap' }; }
/** The words behind “plan my year”, here and at the end of setup. */
export const YEAR_ASK = `Help me plan my whole ${YEAR}: a line for each month, a few goals, and a weekly rhythm.`;
export const useChat = create<State>(() => ({ messages: [], busy: false }));
/** Most back and forth with the provider for one message, so a muddled model cannot run up a bill. */
const MAX_TRIPS = 7; const MAX_BOUNCES = 2;

let n = 0; /** which model, and what it was allowed to see */ let history: unknown[] = []; let model = ''; let abort: AbortController | null = null;
/** Calls waiting for the person: a set of questions, or a preview. */
let open: { call: Call; message: number } | null = null;
/** Answers for calls that need no immediate reply, sent along with the next message. */
let owed: Result[] = [];
/** True once the person has answered questions about what they are planning now. The guard refuses goals and plans without it. */
let clarified = false;
/** Goals and habits already previewed since those answers. Something unrelated to them is a new request and needs its own questions. */
let basis: string[] | null = null;
/** The input that has not reached the provider yet, kept so nothing is lost when a request fails or is stopped. */
let failed: Input | null = null;
/** Things that happened on screen since the last message, told to the model with the next one. */
let news: string[] = []; let added: Item[] = [];

const say = (m: Record<string, unknown> & { who: Message['who'] }) => { const id = ++n; useChat.setState((s) => ({ messages: [...s.messages, { ...m, id } as Message] })); return id; };
const change = (id: number, p: object) => useChat.setState((s) => ({ messages: s.messages.map((m) => (m.id === id ? ({ ...m, ...p } as Message) : m)) }));
const identity = (c: AiConfig) => `${c.provider}/${c.base ?? ''}/${c.model}/${JSON.stringify(c.share)}`;
/** A conversation belongs to one model and one set of permissions. If either changed, nothing said before is sent again. True when it started over. */
function startedOver(c: AiConfig): boolean {
  if (!model || model === identity(c)) return false; history = []; open = null; owed = []; failed = null; news = []; added = []; clarified = false; basis = null; model = ''; closePreviews(); useChat.setState({ error: undefined });
  say({ who: 'note', text: 'You changed the assistant’s settings, so this is a new conversation. Nothing from before is sent.' }); return true;
}
export function reset() { abort?.abort(); abort = null; history = []; open = null; owed = []; clarified = false; basis = null; failed = null; news = []; added = []; model = ''; useChat.setState({ messages: [], busy: false, doing: undefined, error: undefined }); }
export const stop = () => abort?.abort();

async function run(input: Input) {
  const c = getAi(); if (!c || useChat.getState().busy) return;
  if (!model) model = identity(c); const ctl = new AbortController(); abort = ctl; useChat.setState({ busy: true, doing: 'Thinking', error: undefined }); let bounces = 0; let swapped = false;
  try {
    for (let trip = 0; trip < MAX_TRIPS; trip++) {
      failed = input; const cfg = getAi(); if (!cfg || startedOver(cfg)) return; if (usedToday(cfg).n >= cfg.cap) { useChat.setState({ error: { kind: 'cap', text: `That is ${cfg.cap} requests today, the limit you set. Raise it in settings, or carry on tomorrow.` } }); return; }
      const text = history.length ? input.text : `<planner_data>\n${JSON.stringify(briefing(cfg.share))}\n</planner_data>\n\n${input.text ?? ''}`;
      let r: Awaited<ReturnType<typeof turn>>; try { r = await turn(cfg, { system: SYSTEM, tools: TOOLS, history, input: { ...input, text }, signal: ctl.signal }); }
      catch (e) { // the model was withdrawn since yesterday: find the one that replaced it, once, and carry on
        if (!(e instanceof AiError && e.kind === 'model') || cfg.auto === false || swapped || ctl.signal.aborted) throw e; swapped = true; useChat.setState({ doing: 'Finding a newer model' }); await freshen(true); const next = getAi(); if (!next || next.model === cfg.model) throw e;
        if (history.length) { startedOver(next); return; } model = identity(next); continue;
      } if (ctl.signal.aborted) return; const after = getAi(); if (after && startedOver(after)) return;
      history = r.history; failed = null; countUse(r.tokens); let words = cleanText(r.text); const speak = () => { if (words) say({ who: 'ai', text: words }); words = ''; }; // held back until the draft that came with it is accepted
      if (!r.calls.length) { if (!words) say({ who: 'note', text: 'There was no answer to that. Try putting it another way.' }); speak(); return; }
      const results: Result[] = []; let stopHere = false; const answer = (call: Call, output: string, error = false) => results.push({ id: call.id, name: call.name, output, error });
      const asking = r.calls.find((x) => x.name === ask.name);
      for (const call of r.calls) {
        if (stopHere) { answer(call, 'Not run. Wait for the person first.', true); continue; }
        if (call.name === look.name) { useChat.setState({ doing: 'Checked your calendar, now planning' }); const x = lookAt(call.input.from, call.input.to, cfg.share); answer(call, x.output, x.error); }
        else if (call.name === ask.name) { const q = cleanQuestions(call.input.questions); if (!q.length) { answer(call, 'There were no questions in that.', true); continue; } speak(); open = { call, message: say({ who: 'ask', questions: q }) }; stopHere = true; }
        else if (call.name === propose.name) {
          if (asking) { answer(call, 'Not shown. Wait for the answers to your questions, then propose.', true); continue; }
          const raw = Array.isArray(call.input.items) ? call.input.items : []; if (!raw.length) { answer(call, 'The list was empty.', true); continue; }
          if (needsQuestions(raw) && (!clarified || (basis && unrelated(raw, basis).length))) { answer(call, 'Not shown. Ask the person your questions with "ask" first: this adds a goal, a habit, something that repeats, or a long list, and they have not answered any questions about it.' + (clarified && basis ? ` New since your last questions: ${JSON.stringify(unrelated(raw, basis))}.` : ''), true); continue; }
          const all = world(); const seen = check(raw, { ...all, ...(cfg.share.goals ? {} : { goals: [] }), ...(cfg.share.habits ? {} : { habits: [] }), ...(cfg.share.calendar ? {} : { events: [], tasks: [] }) }); /* what the model may be told */ const clash = seen.ok.filter((x) => x.fix.length); const more = bounces < MAX_BOUNCES && trip < MAX_TRIPS - 1;
          if (more && (seen.bad.length || clash.length || seen.notes.length)) { bounces++; useChat.setState({ doing: 'Fixing clashes in the plan' }); answer(call, `Not shown yet. Fix these and propose the full list again. If they asked for exactly this, propose it unchanged${bounces === MAX_BOUNCES ? '. This is the last try; after this it is shown with the warnings' : ''}: ${JSON.stringify({ rejected: seen.bad, problems: clash.map((x) => ({ title: x.title, problems: x.fix })), overall: seen.notes })}`, true); continue; }
          const v = check(raw, all); /* what the person sees */ if (!v.ok.length) { answer(call, `Nothing could be shown: ${seen.bad.length ? JSON.stringify(seen.bad) : 'it clashes with something they have not shared'}. Explain in one sentence and ask what they would like instead.`, true); continue; }
          closePreviews(); speak(); basis = [...(basis ?? []), ...raw.map(titleOf)]; open = { call, message: say({ who: 'preview', summary: cleanText(call.input.summary, 400), items: v.ok, left: v.bad, notes: v.notes, state: 'open' }) }; stopHere = true;
        } else answer(call, 'There is no such tool.', true);
      }
      if (stopHere) { owed = results; return; } if (!r.calls.some((x) => x.name === propose.name)) speak();
      input = { results };
    }
    say({ who: 'note', text: 'That took too many steps, so I stopped it. Try asking for a smaller piece.' }); failed = input;
  } catch (e) { if (abort !== ctl) return; if (ctl.signal.aborted) { say({ who: 'note', text: 'Stopped.' }); return; } useChat.setState({ error: e instanceof AiError ? { text: e.message, kind: e.kind } : { text: 'Something went wrong with that answer. Try again.', kind: 'other' } }); if (!(e instanceof AiError)) console.error('Assistant', (e as Error)?.name); }
  finally { if (abort === ctl) { abort = null; useChat.setState({ busy: false, doing: undefined }); } }
}
const closePreviews = () => useChat.setState((s) => ({ messages: s.messages.map((m) => (m.who === 'preview' && m.state === 'open' ? { ...m, state: 'closed' as const } : m)) }));
/** Settles whatever is waiting, together with anything owed from the same turn. */
function settle(output: string): Result[] { const all = [...owed, ...(open ? [{ id: open.call.id, name: open.call.name, output }] : [])]; open = null; owed = []; return all; }

const YES = /^(?:(?:yes|yep|yeah|ok(?:ay)?|sure|please|add|it|them|all|everything|that|now|confirm(?:ed)?|go ahead|do it|looks good|perfect|great|save|haan|ho|theek hai|kar do)[\s,.!]*)+$/i;
/** Sends a message, with anything still unanswered or unsent from before. */
function deliver(text: string, results: Result[]) {
  if (added.length && !added.some((x) => present(x.make))) news.push('They have since undone that. None of it is in the planner now.'); added = [];
  const before = failed; failed = null; const note = news.length ? `<planner_note>${news.join(' ')}</planner_note>` : ''; news = [];
  return run({ results: [...(before?.results ?? []), ...results], text: [before?.text, note, text].filter(Boolean).join('\n\n') || undefined });
}
export async function send(raw: string) {
  const text = raw.trim().slice(0, 4000); const c = getAi(); if (!text || !c || useChat.getState().busy) return;
  if (text.match(KEYLIKE)) { say({ who: 'note', text: 'That looks like an API key, so it was not sent. Keys belong in settings.' }); return; }
  if (!history.length && !useChat.getState().messages.length) { useChat.setState({ busy: true, doing: 'Getting ready' }); try { await freshen(); } finally { useChat.setState({ busy: false, doing: undefined }); } model = ''; }
  startedOver(getAi() ?? c);
  const shown = useChat.getState().messages.some((m) => m.who === 'preview' && m.state === 'open');
  if (shown && YES.test(text)) { say({ who: 'you', text }); say({ who: 'note', text: 'Typing does not add anything. Tick what you want in the preview, then press the Add button under it.' }); return; }
  say({ who: 'you', text });
  if (open?.call.name === ask.name) { change(open.message, { answers: [] }); clarified = true; basis = null; return deliver('', settle(`They replied in their own words: ${text}`)); }
  if (open) return deliver(text, settle('Not added yet. The preview is still on screen and they can still press Add. Their message follows.'));
  const results = owed; owed = []; return deliver(text, results);
}
/** Answers to the questions on screen, in order. An empty answer means "you decide". */
export async function answer(answers: string[]) {
  const c = getAi(); if (!c || open?.call.name !== ask.name || useChat.getState().busy || startedOver(c)) return; const m = useChat.getState().messages.find((x) => x.id === open!.message); if (m?.who !== 'ask') return;
  const said = m.questions.map((_, i) => (answers[i] ?? '').trim().slice(0, 500).replace(KEYLIKE, '')); change(m.id, { answers: said }); clarified = true; basis = null;
  return deliver('', settle(JSON.stringify(m.questions.map((q, i) => ({ question: q.question, answer: said[i] || 'No answer. Use a sensible, modest guess and say what you assumed.' }))))); 
}
/** The only way anything from the assistant gets into the planner. */
export function confirm(message: number, keys: string[]) {
  const m = useChat.getState().messages.find((x) => x.id === message); if (m?.who !== 'preview' || m.state !== 'open' || !keys.length || useChat.getState().busy) return;
  const picked = m.items.filter((x) => keys.includes(x.key)); const chosen = picked.filter((x) => !passed(x.make)); if (chosen.length < picked.length) say({ who: 'note', text: `${picked.length - chosen.length === 1 ? 'One of these is' : 'Some of these are'} for a day that has passed since the preview, so ${picked.length - chosen.length === 1 ? 'it was' : 'they were'} left out. Ask for new dates if you still want ${picked.length - chosen.length === 1 ? 'it' : 'them'}.` });
  if (!chosen.length) { change(message, { state: 'closed' }); close(message, 'They pressed Add, but every date had passed, so nothing was added.'); return; } const done = addItems(chosen); const skipped = m.items.filter((x) => !chosen.includes(x)).map((x) => x.title);
  change(message, { state: 'added', items: chosen }); added = chosen; close(message, `They pressed Add. Added: ${JSON.stringify(done)}.${skipped.length ? ` Left out by them: ${JSON.stringify(skipped)}.` : ''}`);
}
export function discard(message: number) { const m = useChat.getState().messages.find((x) => x.id === message); if (m?.who !== 'preview' || m.state !== 'open') return; change(message, { state: 'closed' }); close(message, 'They closed the preview. Nothing was added.'); }
/** Tells the model what happened, but only when the person next writes: it is not worth a paid request by itself. */
function close(message: number, what: string) { if (open?.message === message) owed = settle(what); else news.push(what); clarified = false; basis = null; }
export async function retry() { const c = getAi(); if (!c || useChat.getState().busy || startedOver(c) || !failed) return; const again = failed; await run(again); }

/** Three goal ideas during setup, from the answers so far. They appear as options; choosing one is still up to the person. */
export interface About { area: string; words?: string; areas: string[]; scores: Record<string, number>; hours: number; best: string; goals: string[] }
export async function goalIdeas(a: About): Promise<{ title: string; steps: string[]; habit: string; hours: number; why: string }[]> {
  const c = getAi(); if (!c) return []; if (usedToday(c).n >= c.cap) throw new AiError('You have reached the daily limit you set.', 'limit');
  const clean = (s: string) => s.replace(KEYLIKE, '').slice(0, 200); const about = { area: a.area, in_their_words: a.words ? clean(a.words) : undefined, areas_that_matter: a.areas, scores_out_of_10: a.scores, free_hours_a_week_for_everything: a.hours, best_time: a.best, other_goals: c.share.goals ? a.goals.map(clean) : undefined }; // only these, whatever else setup knows
  await freshen(); const r = await turn(getAi() ?? c, { system: SYSTEM, tools: [offer], history: [], input: { results: [], text: `The person is setting up their planner. Their answers so far: ${JSON.stringify(about)}. Call "offer" once with three goals for this one area: one modest, one solid, one different in kind. No questions this time.` } }); countUse(r.tokens);
  const { unsafe } = await import('./guard'); const raw = r.calls.find((x) => x.name === offer.name)?.input.ideas; const str = (v: unknown, m: number) => cleanText(v, m).replace(/\n/g, ' ').replace(/\.$/, '');
  return (Array.isArray(raw) ? raw : []).slice(0, 3).flatMap((x: Record<string, unknown>) => { const title = str(x?.title, 80); const steps = (Array.isArray(x?.steps) ? x.steps : []).map((s) => str(s, 90)).filter(Boolean).slice(0, 6); const habit = str(x?.habit, 60); const hours = typeof x?.hours === 'number' && x.hours > 0 ? Math.min(20, x.hours) : 1; return title && steps.length > 1 && !unsafe([title, habit, ...steps].join(' ')) ? [{ title, steps, habit, hours, why: str(x.why, 110) }] : []; });
}

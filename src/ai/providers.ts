import { useSync } from '@/store/sync';
import { aiName, COMPANIES, getAi, providerOf, redact, saveAi, countUse, type AiConfig, type Provider } from './config';
import { prices, rank } from './pick';
import { TOOLS } from './tools';
/** One small adapter per provider. Each keeps the conversation in that provider's own shape and only ever appends to it. */
export interface Tool { name: string; description: string; schema: Record<string, unknown> }
export interface Call { id: string; name: string; input: Record<string, unknown> }
export interface Result { id: string; name: string; output: string; error?: boolean }
export interface Input { text?: string; results: Result[] }
export interface Turn { history: unknown[]; text: string; calls: Call[]; tokens: number }
type J = Record<string, any>;
interface Ask { /** for 'other': its address and name */ base?: string; label?: string; key: string; model: string; system: string; tools: Tool[]; history: unknown[]; input: Input; signal?: AbortSignal }
type Where = Pick<AiConfig, 'provider' | 'base' | 'label'>;
interface Adapter { models(key: string, at: Where): Promise<{ id: string; name: string }[]>; turn(a: Ask): Promise<Turn> }
const MAX_OUT = 16_000;

export class AiError extends Error { constructor(message: string, readonly kind: 'key' | 'limit' | 'model' | 'busy' | 'offline' | 'refused' | 'length' | 'other') { super(message); } }
/** The addresses this page is allowed to talk to by itself. Everything else goes through the planner's own server. */
const DIRECT = new Set(['https://api.anthropic.com', 'https://generativelanguage.googleapis.com', 'https://api.openai.com', ...COMPANIES.map((c) => new URL(c.base).origin)]);
/** Asks through the planner's own server, which passes the request on and keeps nothing. */
async function relayed(url: string, o: RequestInit): Promise<{ status: number; body: string }> {
  const r = await fetch('api/ai', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'same-origin', signal: o.signal, body: JSON.stringify({ url, method: o.method, headers: o.headers, body: o.body }) });
  const j = (await r.json().catch(() => null)) as J | null; if (!r.ok || typeof j?.status !== 'number') throw new AiError(String(j?.error ?? 'Your planner’s server could not reach that AI.'), 'offline'); return { status: j.status, body: String(j.body ?? '') };
}
async function http(at: Where, url: string, headers: Record<string, string>, body?: unknown, signal?: AbortSignal): Promise<J> {
  const name = aiName(at); const maker = at.provider === 'other' ? name : providerOf(at.provider).maker; const limit = AbortSignal.timeout(body ? 240_000 : 20_000); const signedIn = !!useSync.getState().user;
  const o: RequestInit = { method: body ? 'POST' : 'GET', headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: signal ? AbortSignal.any([signal, limit]) : limit, credentials: 'omit', referrerPolicy: 'no-referrer' };
  const late = () => new AiError(`${name} took too long to answer. Try again, or ask for a smaller piece.`, 'offline'); let status: number; let text: string;
  if (!DIRECT.has(new URL(url).origin) && !signedIn) throw new AiError('To use an AI at your own address, sign in to your planner first. It is reached through your planner’s server.', 'other');
  try { if (!DIRECT.has(new URL(url).origin)) ({ status, body: text } = await relayed(url, o)); else { const r = await fetch(url, o); status = r.status; text = await r.text(); } }
  catch (e) {
    if (signal?.aborted) throw e; if (limit.aborted) throw late(); if (e instanceof AiError) throw e;
    // Some companies hide their refusals from browsers, which then looks like a broken connection. The server can read the real reason.
    if (!signedIn) throw new AiError(`Could not reach ${maker}, or it refused without saying why. Check your connection, that the key is active, and that it has credit.`, 'offline');
    try { ({ status, body: text } = await relayed(url, o)); } catch (x) { if (signal?.aborted) throw x; if (limit.aborted) throw late(); throw new AiError(`Could not reach ${maker}. Check your connection.`, 'offline'); }
  }
  let j: J | null = null; try { j = JSON.parse(text) as J; } catch { /* not an answer */ } if (status >= 200 && status < 300 && j) return j;
  const err = Array.isArray(j) ? j[0]?.error : j?.error; const said = redact(String((typeof err === 'string' ? err : err?.message) ?? j?.message ?? '')).slice(0, 220); const about = said ? ` It said: ${said}` : '';
  if (status === 402 || status === 429 || /credit|quota|billing|insufficient/i.test(said)) throw new AiError(`${maker} says this key is out of credit or has hit its limit.${about}`, 'limit');
  if (/api.?key (?:is )?(?:not valid|invalid|expired|provided)|(?:invalid|incorrect|expired|no).{0,12}api.?key/i.test(said) || (status === 401 && !/cors|retention/i.test(said))) throw new AiError(`${maker} did not accept that key. Check that you copied all of it and that it is switched on.${about}`, 'key');
  if (status === 404 || ((status === 400 || status === 403 || status === 422) && /model/i.test(said))) throw new AiError(`This key cannot use that model.${about}`, 'model');
  if (status >= 500) throw new AiError(`${maker} is busy or down. Try again in a minute.`, 'busy');
  throw new AiError(`${maker} could not answer that.${about}`, 'other');
}
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const cut = (what: string) => { throw new AiError(`${what} ran out of room before finishing. Ask for a smaller piece, such as one month.`, 'length'); };
const no = (what: string) => { throw new AiError(`${what} declined to answer that. Try putting it another way.`, 'refused'); };

const HOST = { claude: providerOf('claude').host, gemini: providerOf('gemini').host, openai: providerOf('openai').host };
const claudeHeaders = (key: string) => ({ 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' });
const claude: Adapter = {
  async models(key, at) { const j = await http(at, `${HOST.claude}/v1/models?limit=100`, claudeHeaders(key)); return (j.data as J[] ?? []).map((m) => ({ id: String(m.id), name: String(m.display_name ?? m.id) })); },
  async turn({ key, model, system, tools, history, input, signal }) {
    const content: J[] = [...input.results.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: r.output, ...(r.error ? { is_error: true } : {}) })), ...(input.text ? [{ type: 'text', text: input.text }] : [])]; const messages = [...history, { role: 'user', content }];
    const j = await http({ provider: 'claude' }, `${HOST.claude}/v1/messages`, claudeHeaders(key), { model, max_tokens: MAX_OUT, cache_control: { type: 'ephemeral' }, system, tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema })), messages }, signal);
    if (j.stop_reason === 'refusal') no('Claude'); if (j.stop_reason === 'max_tokens' || j.stop_reason === 'model_context_window_exceeded') cut('Claude');
    const blocks = (j.content ?? []) as J[]; // passed back whole and unchanged: thinking blocks are only valid that way
    return { history: [...messages, { role: 'assistant', content: blocks }], text: blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n'), calls: j.stop_reason === 'tool_use' ? blocks.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, input: isObj(b.input) ? b.input : {} })) : [], tokens: (j.usage?.input_tokens ?? 0) + (j.usage?.output_tokens ?? 0) + (j.usage?.cache_creation_input_tokens ?? 0) + (j.usage?.cache_read_input_tokens ?? 0) };
  },
};
const gemini: Adapter = {
  async models(key, at) { const j = await http(at, `${HOST.gemini}/v1beta/models?pageSize=200`, { 'x-goog-api-key': key }); return (j.models as J[] ?? []).filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent') && /^models\/gemini-/.test(m.name) && !/image|tts|audio|live|embed|robotics|computer|banana|customtools|omni/i.test(m.name)).map((m) => ({ id: String(m.name).slice(7), name: String(m.displayName ?? m.name.slice(7)) })); },
  async turn({ key, model, system, tools, history, input, signal }) {
    const parts: J[] = [...input.results.map((r) => ({ functionResponse: { ...(r.id.startsWith('local-') ? {} : { id: r.id }), name: r.name, response: r.error ? { error: r.output } : { result: r.output } } })), ...(input.text ? [{ text: input.text }] : [])]; const contents = [...history, { role: 'user', parts }];
    const j = await http({ provider: 'gemini' }, `${HOST.gemini}/v1beta/models/${encodeURIComponent(model)}:generateContent`, { 'x-goog-api-key': key }, { systemInstruction: { parts: [{ text: system }] }, contents, tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parameters: t.schema })) }], generationConfig: { maxOutputTokens: MAX_OUT } }, signal);
    const c = (j.candidates ?? [])[0] as J | undefined; if (!c || /SAFETY|PROHIBITED|BLOCKLIST|RECITATION|SPII/.test(c.finishReason ?? '')) no('Gemini'); if (c!.finishReason === 'MAX_TOKENS') cut('Gemini'); if (/MALFORMED|UNEXPECTED_TOOL/.test(c!.finishReason ?? '')) throw new AiError('Gemini got muddled. Try again.', 'busy');
    const out = (c!.content?.parts ?? []) as J[]; // signatures inside these parts must go back untouched
    return { history: [...contents, { role: 'model', parts: out }], text: out.filter((p) => p.text && !p.thought).map((p) => p.text).join('\n'), calls: out.filter((p) => p.functionCall).map((p, i) => ({ id: p.functionCall.id ?? `local-${contents.length}-${i}`, name: p.functionCall.name, input: isObj(p.functionCall.args) ? p.functionCall.args : {} })), tokens: j.usageMetadata?.totalTokenCount ?? 0 };
  },
};
const thinks = (m: string) => /^(gpt-[5-9]|o\d)/.test(m);
const openai: Adapter = {
  async models(key, at) { const j = await http(at, `${HOST.openai}/v1/models`, { authorization: `Bearer ${key}` }); return (j.data as J[] ?? []).filter((m) => /^(gpt-[4-9]|o\d)/.test(m.id) && !/audio|realtime|image|transcribe|tts|search|codex|instruct|chat|deep-research|cyber/.test(m.id)).sort((a, b) => (b.created ?? 0) - (a.created ?? 0)).map((m) => ({ id: String(m.id), name: String(m.id) })); },
  async turn({ key, model, system, tools, history, input, signal }) {
    const sent = [...history, ...input.results.map((r) => ({ type: 'function_call_output', call_id: r.id, output: r.error ? `Error: ${r.output}` : r.output })), ...(input.text ? [{ role: 'user', content: input.text }] : [])];
    const j = await http({ provider: 'openai' }, `${HOST.openai}/v1/responses`, { authorization: `Bearer ${key}` }, { model, instructions: system, input: sent, tools: tools.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.schema, strict: false })), store: false, max_output_tokens: MAX_OUT, ...(thinks(model) ? { include: ['reasoning.encrypted_content'] } : {}) }, signal);
    if (j.status === 'incomplete') j.incomplete_details?.reason === 'content_filter' ? no('ChatGPT') : cut('ChatGPT'); const out = (j.output ?? []) as J[]; const said = out.filter((o) => o.type === 'message').flatMap((o) => (o.content ?? []) as J[]);
    if (said.length && said.every((c) => c.type === 'refusal')) no('ChatGPT');
    const args = (s: string) => { try { const v: unknown = JSON.parse(s); return isObj(v) ? v : {}; } catch { return {}; } };
    return { history: [...sent, ...out], text: said.filter((c) => c.type === 'output_text').map((c) => c.text).join('\n'), calls: out.filter((o) => o.type === 'function_call').map((o) => ({ id: o.call_id, name: o.name, input: args(o.arguments) })), tokens: j.usage?.total_tokens ?? 0 };
  },
};
/** Everybody else: the common "chat completions" format, which nearly every AI company also offers. */
const other: Adapter = {
  async models(key, at) { const j = await http(at, `${at.base}/models`, { authorization: `Bearer ${key}` }); return ((Array.isArray(j) ? j : j.data ?? []) as J[]).filter((m) => m?.id && m.active !== false && !(m.capabilities && m.capabilities.function_calling === false) && !/embed|whisper|tts|image|moderation|guard|transcribe|ocr|audio|:batch|:free/i.test(m.id)).sort((a, b) => (b.created ?? 0) - (a.created ?? 0)).map((m) => ({ id: String(m.id), name: String(m.name ?? m.id) })); },
  async turn({ base, label, key, model, system, tools, history, input, signal }) {
    const messages = [...history, ...input.results.map((r) => ({ role: 'tool', tool_call_id: r.id, content: r.error ? `Error: ${r.output}` : r.output })), ...(input.text ? [{ role: 'user', content: input.text }] : [])]; const who = label || 'The AI';
    const j = await http({ provider: 'other', base, label }, `${base}/chat/completions`, { authorization: `Bearer ${key}` }, { model, messages: [{ role: 'system', content: system }, ...messages], tools: tools.map((t) => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.schema } })), max_tokens: MAX_OUT }, signal);
    const c = (j.choices ?? [])[0] as J | undefined; if (!c?.message) throw new AiError(`${who} sent back an answer the planner cannot read.`, 'other'); if (c.finish_reason === 'content_filter' || c.message.refusal) no(who); if (c.finish_reason === 'length') cut(who);
    const args = (s: unknown) => { try { const v: unknown = typeof s === 'string' ? JSON.parse(s) : s; return isObj(v) ? v : {}; } catch { return {}; } };
    return { history: [...messages, c.message], text: typeof c.message.content === 'string' ? c.message.content : '', calls: ((c.message.tool_calls ?? []) as J[]).filter((x) => x.function?.name).map((x) => ({ id: String(x.id), name: x.function.name, input: args(x.function.arguments) })), tokens: j.usage?.total_tokens ?? 0 };
  },
};
const ADAPTERS: Record<Provider, Adapter> = { claude, gemini, openai, other };
export const turn = (c: Pick<AiConfig, 'provider' | 'key' | 'model' | 'base' | 'label'>, a: Omit<Ask, 'key' | 'model' | 'base' | 'label'>) => ADAPTERS[c.provider].turn({ ...a, key: c.key, model: c.model, base: c.base, label: c.label });

/** One very short real question, with the planner's own tools attached, so a model that cannot do the job is found out here. */
async function works(at: Where, key: string, model: string) {
  try { const r = await turn({ ...at, key, model }, { system: 'This is a connection test. Reply with the single word OK and use no tools.', tools: TOOLS, history: [], input: { results: [], text: 'Reply OK.' } }); countUse(r.tokens); }
  catch (e) { if (!(e instanceof AiError && (e.kind === 'length' || e.kind === 'refused'))) throw e; } // it answered, which is all that matters
}
export interface Chosen { models: { id: string; name: string }[]; model: string; auto: true; picked: number }
/** Finds out what the key can use, takes the best model in the middle of the range, and proves that it answers before it is saved. */
export async function checkKey(provider: Provider, key: string, more: { base?: string; label?: string } = {}): Promise<Chosen> {
  const at = { provider, ...more }; const [found, list] = await Promise.all([ADAPTERS[provider].models(key, at), prices()]); if (!found.length) throw new AiError('That key works, but it has no models this planner can use.', 'model');
  const order = rank(provider, found.map((m) => m.id), list); const models = order.map((id) => found.find((m) => m.id === id)!); let why: AiError | undefined;
  for (const model of order.slice(0, 5)) try { await works(at, key, model); return { models, model, auto: true, picked: Date.now() }; }
  catch (e) { if (!(e instanceof AiError)) throw e; if (e.kind === 'key' || e.kind === 'offline') throw e; if (!why || e.kind === 'limit') why = e; } // not this one: try the next best
  throw why!;
}
/** Keeps the choice current. Looks once a day at most, and only pays for a test when a better model has appeared. */
export async function freshen(force = false): Promise<void> {
  const c = getAi(); if (!c || c.auto === false || (!force && Date.now() - (c.picked ?? 0) < 86_400_000)) return; const at = { provider: c.provider, base: c.base, label: c.label };
  try {
    if (!force) { const [found, list] = await Promise.all([ADAPTERS[c.provider].models(c.key, at), prices()]); const order = rank(c.provider, found.map((m) => m.id), list); if (order[0] === c.model) return keep(c, { models: order.map((id) => found.find((m) => m.id === id)!), auto: true, picked: Date.now() }); }
    keep(c, await checkKey(c.provider, c.key, at));
  } catch (e) { if (force) throw e; /* carry on with the one that worked yesterday */ }
}
/** Only if they have not changed the key or the choice in the meantime. */
const keep = (c: AiConfig, p: Partial<AiConfig>) => { const now = getAi(); if (now && now.key === c.key && now.provider === c.provider && now.auto !== false) saveAi(p); };

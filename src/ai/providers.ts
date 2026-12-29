import { providerOf, redact, type AiConfig, type Provider } from './config';
/** One small adapter per provider. Each keeps the conversation in that provider's own shape and only ever appends to it. */
export interface Tool { name: string; description: string; schema: Record<string, unknown> }
export interface Call { id: string; name: string; input: Record<string, unknown> }
export interface Result { id: string; name: string; output: string; error?: boolean }
export interface Input { text?: string; results: Result[] }
export interface Turn { history: unknown[]; text: string; calls: Call[]; tokens: number }
type J = Record<string, any>;
interface Ask { key: string; model: string; system: string; tools: Tool[]; history: unknown[]; input: Input; signal?: AbortSignal }
interface Adapter { models(key: string): Promise<{ id: string; name: string }[]>; best(ids: string[]): string; turn(a: Ask): Promise<Turn> }
const MAX_OUT = 16_000;

export class AiError extends Error { constructor(message: string, readonly kind: 'key' | 'limit' | 'model' | 'busy' | 'offline' | 'refused' | 'length' | 'other') { super(message); } }
async function http(p: Provider, path: string, headers: Record<string, string>, body?: unknown, signal?: AbortSignal): Promise<J> {
  const { host, name, maker } = providerOf(p); const limit = AbortSignal.timeout(body ? 240_000 : 20_000); let r: Response;
  try { r = await fetch(host + path, { method: body ? 'POST' : 'GET', headers: { ...headers, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: signal ? AbortSignal.any([signal, limit]) : limit, credentials: 'omit', referrerPolicy: 'no-referrer' }); }
  catch (e) { if (signal?.aborted) throw e; throw new AiError(limit.aborted ? `${name} took too long to answer. Try again, or ask for a smaller piece.` : `Could not reach ${maker}. Check your connection.`, 'offline'); }
  const j = (await r.json().catch(() => null)) as J | null; if (r.ok && j) return j;
  const said = redact(String(j?.error?.message ?? '')).slice(0, 180);
  if (r.status === 401 || r.status === 403 || /api key not valid|invalid.*api key/i.test(said)) throw new AiError(`${maker} did not accept that key. Check that you copied all of it and that it is switched on.`, 'key');
  if (r.status === 429 || /credit|quota|billing/i.test(said)) throw new AiError(`${maker} says this key is out of credit or has hit its limit. ${said}`.trim(), 'limit');
  if (r.status === 404) throw new AiError(`This key cannot use that model. Pick another in settings.`, 'model');
  if (r.status >= 500) throw new AiError(`${maker} is busy or down. Try again in a minute.`, 'busy');
  throw new AiError(`${maker} could not answer that. ${said}`.trim(), 'other');
}
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const cut = (what: string) => { throw new AiError(`${what} ran out of room before finishing. Ask for a smaller piece, such as one month.`, 'length'); };
const no = (what: string) => { throw new AiError(`${what} declined to answer that. Try putting it another way.`, 'refused'); };

const claudeHeaders = (key: string) => ({ 'x-api-key': key, 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' });
const claude: Adapter = {
  async models(key) { const j = await http('claude', '/v1/models?limit=100', claudeHeaders(key)); return (j.data as J[] ?? []).map((m) => ({ id: String(m.id), name: String(m.display_name ?? m.id) })); },
  best: (ids) => ids.find((x) => x === 'claude-opus-5-6') ?? ids[0],
  async turn({ key, model, system, tools, history, input, signal }) {
    const content: J[] = [...input.results.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: r.output, ...(r.error ? { is_error: true } : {}) })), ...(input.text ? [{ type: 'text', text: input.text }] : [])]; const messages = [...history, { role: 'user', content }];
    const j = await http('claude', '/v1/messages', claudeHeaders(key), { model, max_tokens: MAX_OUT, cache_control: { type: 'ephemeral' }, system, tools: tools.map((t) => ({ name: t.name, description: t.description, input_schema: t.schema })), messages }, signal);
    if (j.stop_reason === 'refusal') no('Claude'); if (j.stop_reason === 'max_tokens' || j.stop_reason === 'model_context_window_exceeded') cut('Claude');
    const blocks = (j.content ?? []) as J[]; // passed back whole and unchanged: thinking blocks are only valid that way
    return { history: [...messages, { role: 'assistant', content: blocks }], text: blocks.filter((b) => b.type === 'text').map((b) => b.text).join('\n'), calls: j.stop_reason === 'tool_use' ? blocks.filter((b) => b.type === 'tool_use').map((b) => ({ id: b.id, name: b.name, input: isObj(b.input) ? b.input : {} })) : [], tokens: (j.usage?.input_tokens ?? 0) + (j.usage?.output_tokens ?? 0) + (j.usage?.cache_creation_input_tokens ?? 0) + (j.usage?.cache_read_input_tokens ?? 0) };
  },
};
const gemini: Adapter = {
  async models(key) { const j = await http('gemini', '/v1beta/models?pageSize=200', { 'x-goog-api-key': key }); return (j.models as J[] ?? []).filter((m) => (m.supportedGenerationMethods ?? []).includes('generateContent') && /^models\/gemini-/.test(m.name) && !/image|tts|audio|live|embed|robotics|computer|banana|customtools/i.test(m.name)).map((m) => ({ id: String(m.name).slice(7), name: String(m.displayName ?? m.name.slice(7)) })); },
  best: (ids) => ['gemini-helium', 'gemini-flash-latest'].find((x) => ids.includes(x)) ?? ids.find((x) => /flash/.test(x) && !/lite/.test(x)) ?? ids[0],
  async turn({ key, model, system, tools, history, input, signal }) {
    const parts: J[] = [...input.results.map((r) => ({ functionResponse: { ...(r.id.startsWith('local-') ? {} : { id: r.id }), name: r.name, response: r.error ? { error: r.output } : { result: r.output } } })), ...(input.text ? [{ text: input.text }] : [])]; const contents = [...history, { role: 'user', parts }];
    const j = await http('gemini', `/v1beta/models/${encodeURIComponent(model)}:generateContent`, { 'x-goog-api-key': key }, { systemInstruction: { parts: [{ text: system }] }, contents, tools: [{ functionDeclarations: tools.map((t) => ({ name: t.name, description: t.description, parameters: t.schema })) }], generationConfig: { maxOutputTokens: MAX_OUT } }, signal);
    const c = (j.candidates ?? [])[0] as J | undefined; if (!c || /SAFETY|PROHIBITED|BLOCKLIST|RECITATION|SPII/.test(c.finishReason ?? '')) no('Gemini'); if (c!.finishReason === 'MAX_TOKENS') cut('Gemini'); if (/MALFORMED|UNEXPECTED_TOOL/.test(c!.finishReason ?? '')) throw new AiError('Gemini got muddled. Try again.', 'busy');
    const out = (c!.content?.parts ?? []) as J[]; // signatures inside these parts must go back untouched
    return { history: [...contents, { role: 'model', parts: out }], text: out.filter((p) => p.text && !p.thought).map((p) => p.text).join('\n'), calls: out.filter((p) => p.functionCall).map((p, i) => ({ id: p.functionCall.id ?? `local-${contents.length}-${i}`, name: p.functionCall.name, input: isObj(p.functionCall.args) ? p.functionCall.args : {} })), tokens: j.usageMetadata?.totalTokenCount ?? 0 };
  },
};
const thinks = (m: string) => /^(gpt-[5-9]|o\d)/.test(m);
const openai: Adapter = {
  async models(key) { const j = await http('openai', '/v1/models', { authorization: `Bearer ${key}` }); return (j.data as J[] ?? []).filter((m) => /^(gpt-[4-9]|o\d)/.test(m.id) && !/audio|realtime|image|transcribe|tts|search|codex|instruct|chat|deep-research/.test(m.id)).sort((a, b) => (b.created ?? 0) - (a.created ?? 0)).map((m) => ({ id: String(m.id), name: String(m.id) })); },
  best: (ids) => ids.find((x) => !/mini|nano|pro/.test(x)) ?? ids[0],
  async turn({ key, model, system, tools, history, input, signal }) {
    const sent = [...history, ...input.results.map((r) => ({ type: 'function_call_output', call_id: r.id, output: r.error ? `Error: ${r.output}` : r.output })), ...(input.text ? [{ role: 'user', content: input.text }] : [])];
    const j = await http('openai', '/v1/responses', { authorization: `Bearer ${key}` }, { model, instructions: system, input: sent, tools: tools.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.schema, strict: false })), store: false, max_output_tokens: MAX_OUT, ...(thinks(model) ? { include: ['reasoning.encrypted_content'] } : {}) }, signal);
    if (j.status === 'incomplete') j.incomplete_details?.reason === 'content_filter' ? no('ChatGPT') : cut('ChatGPT'); const out = (j.output ?? []) as J[]; const said = out.filter((o) => o.type === 'message').flatMap((o) => (o.content ?? []) as J[]);
    if (said.length && said.every((c) => c.type === 'refusal')) no('ChatGPT');
    const args = (s: string) => { try { const v: unknown = JSON.parse(s); return isObj(v) ? v : {}; } catch { return {}; } };
    return { history: [...sent, ...out], text: said.filter((c) => c.type === 'output_text').map((c) => c.text).join('\n'), calls: out.filter((o) => o.type === 'function_call').map((o) => ({ id: o.call_id, name: o.name, input: args(o.arguments) })), tokens: j.usage?.total_tokens ?? 0 };
  },
};
const ADAPTERS: Record<Provider, Adapter> = { claude, gemini, openai };
/** Asks the provider which models this key can use. It costs nothing and proves the key works. */
export async function checkKey(p: Provider, key: string) { const models = await ADAPTERS[p].models(key); if (!models.length) throw new AiError('That key works, but it has no models this planner can use.', 'model'); return { models, model: ADAPTERS[p].best(models.map((m) => m.id)) }; }
export const turn = (c: Pick<AiConfig, 'provider' | 'key' | 'model'>, a: Omit<Ask, 'key' | 'model'>) => ADAPTERS[c.provider].turn({ ...a, key: c.key, model: c.model });

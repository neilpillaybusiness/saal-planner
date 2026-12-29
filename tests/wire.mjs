// Stands in for the three AI companies in a browser test: reads what the planner sends and answers in each one's own format.
export const HOSTS = { claude: 'https://api.anthropic.com', gemini: 'https://generativelanguage.googleapis.com', openai: 'https://api.openai.com' };
const LIST = { claude: { data: [{ id: 'claude-opus-5-6', display_name: 'Claude Opus 5.6' }, { id: 'claude-haiku-5-5', display_name: 'Claude Haiku 5.5' }] }, gemini: { models: [{ name: 'models/gemini-flash-latest', displayName: 'Gemini Flash', supportedGenerationMethods: ['generateContent'] }] }, openai: { data: [{ id: 'gpt-6', created: 2 }] } };
/** The conversation as plain turns: { who: 'person' | 'assistant' | 'tool', text?, calls?, name?, output? } */
export function decode(p, b) {
  const out = []; if (p === 'claude') for (const m of b.messages) for (const c of m.content) c.type === 'text' ? out.push({ who: m.role === 'user' ? 'person' : 'assistant', text: c.text }) : c.type === 'tool_use' ? out.push({ who: 'assistant', id: c.id, call: c.name, input: c.input }) : c.type === 'tool_result' && out.push({ who: 'tool', id: c.tool_use_id, output: c.content, error: !!c.is_error });
  if (p === 'gemini') for (const m of b.contents) for (const c of m.parts) c.text ? out.push({ who: m.role === 'user' ? 'person' : 'assistant', text: c.text }) : c.functionCall ? out.push({ who: 'assistant', id: c.functionCall.id, call: c.functionCall.name, input: c.functionCall.args }) : c.functionResponse && out.push({ who: 'tool', id: c.functionResponse.id, output: c.functionResponse.response.result ?? c.functionResponse.response.error, error: !!c.functionResponse.response.error });
  if (p === 'openai') for (const c of b.input) c.role === 'user' ? out.push({ who: 'person', text: c.content }) : c.type === 'message' ? out.push({ who: 'assistant', text: c.content.map((x) => x.text).join('') }) : c.type === 'function_call' ? out.push({ who: 'assistant', id: c.call_id, call: c.name, input: JSON.parse(c.arguments) }) : c.type === 'function_call_output' && out.push({ who: 'tool', id: c.call_id, output: c.output });
  const asked = out.filter((x) => x.call).map((x) => x.id); const got = out.filter((x) => x.who === 'tool').map((x) => x.id); if (asked.some((x) => got.filter((y) => y === x).length !== 1)) throw new Error(`every call needs exactly one result: ${asked} / ${got}`);
  return { turns: out, system: b.system ?? b.instructions ?? b.systemInstruction?.parts[0].text, tools: b.tools[0].functionDeclarations?.map((t) => ({ name: t.name, description: t.description, schema: t.parameters })) ?? b.tools.map((t) => ({ name: t.name, description: t.description, schema: t.input_schema ?? t.parameters })) };
}
let n = 0;
export function encode(p, { text, calls = [] }) {
  const c = calls.map((x) => ({ ...x, id: `call_${++n}` })); const sign = `sig${n}`;
  if (p === 'claude') return { stop_reason: c.length ? 'tool_use' : 'end_turn', content: [{ type: 'thinking', thinking: '', signature: sign }, ...(text ? [{ type: 'text', text }] : []), ...c.map((x) => ({ type: 'tool_use', id: x.id, name: x.name, input: x.input }))], usage: { input_tokens: 900, output_tokens: 200 } };
  if (p === 'gemini') return { candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [...(text ? [{ text }] : []), ...c.map((x) => ({ functionCall: { id: x.id, name: x.name, args: x.input }, thoughtSignature: sign }))] } }], usageMetadata: { totalTokenCount: 1100 } };
  return { status: 'completed', output: [{ type: 'reasoning', id: 'rs', summary: [], encrypted_content: sign }, ...(text ? [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text }] }] : []), ...c.map((x) => ({ type: 'function_call', call_id: x.id, name: x.name, arguments: JSON.stringify(x.input) }))], usage: { total_tokens: 1100 } };
}
/** `brain(decoded)` returns { text, calls }. Every request that leaves the page for a provider is kept in `seen`. */
export async function standIn(page, provider, key, brain) {
  const seen = []; await page.route(`${HOSTS[provider]}/**`, async (r) => {
    const q = r.request(); const h = q.headers(); const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; const reply = (status, j) => r.fulfill({ status, headers: cors, contentType: 'application/json', body: JSON.stringify(j) }); if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    if ((h['x-api-key'] ?? h['x-goog-api-key'] ?? h.authorization?.replace('Bearer ', '')) !== key) return reply(401, { error: { message: 'invalid key' } }); if (q.method() === 'GET') return reply(200, LIST[provider]);
    const b = q.postDataJSON(); seen.push(b); try { await reply(200, encode(provider, await brain(decode(provider, b)))); } catch (e) { console.log('  stand-in:', e.message.slice(0, 200)); await reply(500, { error: { message: 'stand-in failed' } }).catch(() => {}); }
  }); return seen;
}
export const readAll = (p) => p.evaluate(() => new Promise((res) => { const r = indexedDB.open('saal', 1); r.onsuccess = () => { const s = r.result.transaction('docs').objectStore('docs'); const k = s.getAllKeys(); const v = s.getAll(); v.onsuccess = () => res(k.result.map((x, i) => [String(x), v.result[i]])); }; }));

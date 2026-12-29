import { create } from 'zustand';
/**
 * The person's own AI key. It lives in this browser only: outside the planner's records, so it is never synced to a
 * server, never written into a backup, and goes to nobody but the provider it belongs to.
 */
export type Provider = 'claude' | 'gemini' | 'openai';
export interface AiConfig { provider: Provider; key: string; model: string; models: { id: string; name: string }[]; /** what may be sent along with a question */ share: { calendar: boolean; goals: boolean; habits: boolean }; /** most requests in a day */ cap: number; used: { day: string; n: number; tokens: number } }
export const PROVIDERS: { id: Provider; name: string; maker: string; hint: string; url: string; host: string; looks: RegExp }[] = [
  { id: 'claude', name: 'Claude', maker: 'Anthropic', hint: 'sk-ant-…', url: 'https://platform.claude.com/settings/keys', host: 'https://api.anthropic.com', looks: /^sk-ant-/ },
  { id: 'gemini', name: 'Gemini', maker: 'Google', hint: 'AIza…', url: 'https://aistudio.google.com/apikey', host: 'https://generativelanguage.googleapis.com', looks: /^(AIza|AQ\.)/ },
  { id: 'openai', name: 'ChatGPT', maker: 'OpenAI', hint: 'sk-…', url: 'https://platform.openai.com/api-keys', host: 'https://api.openai.com', looks: /^sk-(?!ant-)/ },
];
export const providerOf = (id: Provider) => PROVIDERS.find((p) => p.id === id)!;
/** Which provider a pasted key belongs to, from how it starts. */
export const guessProvider = (key: string): Provider | undefined => PROVIDERS.find((p) => p.looks.test(key.trim()))?.id;
/** Anything shaped like a key, so it is never sent in a message or shown in an error. */
export const KEYLIKE = /\b(sk-[\w-]{16,}|AIza[\w-]{20,}|AQ\.[\w-]{20,})/g;
export const redact = (s: string) => s.replace(KEYLIKE, '[key hidden]');

const KEY = 'saal-ai'; const SHARE: AiConfig['share'] = { calendar: true, goals: true, habits: true }; const day = () => new Date().toDateString();
const read = (): AiConfig | null => { try { const c = JSON.parse(localStorage.getItem(KEY) ?? 'null') as AiConfig | null; return c?.key && c.model && PROVIDERS.some((p) => p.id === c.provider) ? { ...c, share: { ...SHARE, ...c.share } } : null; } catch { return null; } };
export const useAi = create<{ config: AiConfig | null }>(() => ({ config: read() }));
export const getAi = () => useAi.getState().config;
export function saveAi(p: Partial<AiConfig>) { const c = { share: SHARE, cap: 60, used: { day: day(), n: 0, tokens: 0 }, models: [], ...getAi(), ...p } as AiConfig; localStorage.setItem(KEY, JSON.stringify(c)); useAi.setState({ config: c }); }
export function forgetAi() { localStorage.removeItem(KEY); useAi.setState({ config: null }); }
export const usedToday = (c: AiConfig) => (c.used?.day === day() ? c.used : { day: day(), n: 0, tokens: 0 });
export const countUse = (tokens: number) => { const c = read(); if (!c) return; const u = usedToday(c); saveAi({ used: { ...u, n: u.n + 1, tokens: u.tokens + tokens } }); };
if (typeof window !== 'undefined') window.addEventListener('storage', (e) => { if (e.key === KEY) useAi.setState({ config: read() }); });

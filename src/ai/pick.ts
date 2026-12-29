import type { Provider } from './config';
/**
 * Chooses the model. Names and generations change every few weeks, so nothing here is a fixed list: a public price list says what each
 * model costs, when it came out and whether it can use tools. The planner takes the newest one in the middle of the range: not the
 * cheapest, which plans badly, and not the dearest, which is built for heavy work.
 */
export interface Priced { /** normalised name */ n: string; vendor: string; /** dollars for a million words or so of answer */ out: number; made: number; tools: boolean }
const LIST = 'https://openrouter.ai/api/v1/models'; const CACHE = 'saal-ai-prices'; const DAY = 86_400_000;
const LOW = 4; const HIGH = 16; const MIDDLE = 8;
/** claude-sonnet-5.6, claude-sonnet-5-6 and claude-sonnet-5-6-20261221 are one model. */
export const plain = (id: string) => id.toLowerCase().split('/').pop()!.replace(/:.*$/, '').replace(/\./g, '-').replace(/-(\d{8}|\d{4}-\d{2}-\d{2}|latest|preview)$/g, '');
/** Special-purpose, restricted or much slower versions. They stay in the list to choose by hand. */
const SPECIAL = /cyber|bio\b|codex|image|banana|audio|voice|vision|live|embed|guard|safeguard|whisper|tts|ocr|math|code|search|research|batch|omni|robot|multi-agent|preview|exp\b/i;
/** Used only when the price list cannot be reached. */
const MIDDLE_NAMES: Record<Provider, RegExp> = { claude: /sonnet/, gemini: /flash(?!.*lite)/, openai: /-(sol|terra)$|^gpt-[\d.-]+$/, other: /sonnet|medium|flash(?!.*lite)|70b|120b|grok-[\d.-]+$/ };

export function readPrices(j: unknown): Priced[] {
  const all = (j as { data?: unknown[] })?.data; if (!Array.isArray(all)) return [];
  return (all as { id?: unknown; created?: unknown; pricing?: { completion?: unknown }; supported_parameters?: unknown }[]).flatMap((m) => { const id = String(m?.id ?? ''); const out = Number(m?.pricing?.completion) * 1e6; return !id.includes('/') || id.includes(':') || !Number.isFinite(out) || out < 0 ? [] : [{ n: plain(id), vendor: id.split('/')[0], out: Math.round(out * 100) / 100, made: Number(m.created) || 0, tools: Array.isArray(m.supported_parameters) && m.supported_parameters.includes('tools') }]; });
}
/** The public list, at most once a day. No key and nothing about the person is sent. An old copy is better than none. */
export async function prices(): Promise<Priced[]> {
  let kept: { at: number; list: Priced[] } | null = null; try { kept = JSON.parse(localStorage.getItem(CACHE) ?? 'null'); } catch { /* fetch it again */ }
  if (kept && Date.now() - kept.at < DAY && kept.list.length) return kept.list;
  try { const r = await fetch(LIST, { signal: AbortSignal.timeout(8000), credentials: 'omit', referrerPolicy: 'no-referrer' }); const list = r.ok ? readPrices(await r.json()) : []; if (list.length) { try { localStorage.setItem(CACHE, JSON.stringify({ at: Date.now(), list })); } catch { /* full: ask again next time */ } return list; } } catch { /* offline or blocked */ }
  return kept?.list ?? [];
}
/** Every usable model this key has, best choice first. `ids` come from the company itself, newest first where it says so. */
export function rank(provider: Provider, ids: string[], list: Priced[]): string[] {
  const by = new Map<string, Priced>(); for (const p of list) if (!by.has(p.n)) by.set(p.n, p);
  const newest = Math.max(0, ...ids.map((id) => by.get(plain(id))?.made ?? 0)); const old = (p: Priced) => p.made < newest - 270 * 86_400; // seconds: about nine months behind the maker's newest
  const score = ids.map((id, i) => {
    const p = by.get(plain(id)); const odd = SPECIAL.test(id.split('/').pop()!) || (/^(openai\/)?(gpt|o\d)/.test(id) && /-pro\b/.test(id)) /* slow and dear at OpenAI, ordinary elsewhere */ || p?.tools === false; const mid = MIDDLE_NAMES[provider].test(plain(id)); const known = !/\//.test(id) || /^(anthropic|openai|google)\//.test(id); // a shop with hundreds of models: start with the makers people know
    const group = odd ? 9 : p && p.out >= LOW && p.out <= HIGH && known && !old(p) ? 0 : !p && mid && !list.length ? 1 : p && p.out > 0 && !old(p) ? 2 : mid ? 3 : 4;
    return { id, i, group, far: p && p.out > 0 ? Math.abs(Math.log(p.out / MIDDLE)) : 9, made: p?.made ?? 0 };
  });
  return score.sort((a, b) => a.group - b.group || (a.group === 0 ? b.made - a.made || a.far - b.far : a.group === 2 ? a.far - b.far || b.made - a.made : 0) || a.i - b.i).map((x) => x.id);
}

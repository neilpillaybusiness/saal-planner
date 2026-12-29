import { describe, expect, it } from 'vitest';
import { plain, rank, readPrices, type Priced } from '@/ai/pick';
// names, prices for a million tokens out, and dates as they stood on 29 December 2026
const day = (s: string) => Date.parse(s) / 1000; const P = (id: string, out: number, made: string, tools = true) => ({ id, created: day(made), pricing: { completion: String(out / 1e6) }, supported_parameters: tools ? ['tools'] : [] });
const list = readPrices({ data: [P('anthropic/claude-opus-5.6', 20, '2026-12-21'), P('anthropic/claude-sonnet-5.6', 10, '2026-12-21'), P('anthropic/claude-sonnet-5.6:batch', 5, '2026-12-21'), P('anthropic/claude-haiku-5.5', 0.5, '2026-10-08'), P('anthropic/claude-sonnet-5.5', 10, '2026-09-28'), P('anthropic/claude-fable-5.2', 40, '2026-11-10'),
  P('openai/gpt-6.2-cyber', 200, '2026-12-22', false), P('openai/gpt-6.3-astra', 40, '2026-12-11'), P('openai/gpt-6.2-sol', 10, '2026-11-17'), P('openai/gpt-6.2-sol-pro', 10, '2026-11-17'), P('openai/gpt-6.1-terra', 5, '2026-10-26'), P('openai/gpt-6-luna', 0.5, '2026-09-22'),
  P('google/gemini-helium', 7.5, '2026-12-18'), P('google/gemini-nano-banana-3', 7.5, '2026-12-20'), P('google/gemini-4-argon', 20, '2026-10-13'), P('google/gemini-3.5-flash-lite', 2.5, '2026-07-21'), P('deepseek/deepseek-r1', 2.15, '2025-05-28'), P('deepseek/deepseek-v4-pro', 1.5, '2026-08-13'), P('deepseek/deepseek-v4-flash', 0.1, '2026-12-14')] });
const ids = (v: string) => list.filter((p: Priced) => p.vendor === v).map((p) => p.n);
describe('choosing a model', () => {
  it('takes the newest in the middle: not the cheapest, the dearest or a special one', () => { expect(rank('claude', ids('anthropic'), list)[0]).toBe('claude-sonnet-5-6'); expect(rank('openai', ['gpt-6.2-cyber', 'gpt-6.3-astra', 'gpt-6-luna', 'gpt-6.1-terra', 'gpt-6.2-sol-pro', 'gpt-6.2-sol'], list)[0]).toBe('gpt-6.2-sol'); expect(rank('gemini', ids('google'), list)[0]).toBe('gemini-helium'); });
  it('prefers a current model to an old one when all are cheap', () => expect(rank('other', ids('deepseek'), list)[0]).toBe('deepseek-v4-pro'));
  it('follows new names without a change here', () => { const next = [...list, ...readPrices({ data: [P('openai/gpt-7-nova', 9, '2027-03-01')] })]; expect(rank('openai', ['gpt-7-nova', 'gpt-6.2-sol'], next)[0]).toBe('gpt-7-nova'); });
  it('still chooses sensibly when the price list cannot be reached', () => { expect(rank('claude', ['claude-opus-5-6', 'claude-sonnet-5-6', 'claude-haiku-5-5'], [])[0]).toBe('claude-sonnet-5-6'); expect(rank('openai', ['gpt-6.2-cyber', 'gpt-6.2-sol', 'gpt-6-luna'], [])[0]).toBe('gpt-6.2-sol'); expect(rank('gemini', ['gemini-3.5-flash-lite', 'gemini-3.8-flash'], [])[0]).toBe('gemini-3.8-flash'); });
  it('never drops a model, so any can be chosen by hand', () => expect(rank('claude', ids('anthropic'), list)).toHaveLength(5));
  it('knows one model by all its names, and survives a strange list', () => { expect(plain('anthropic/claude-sonnet-5.6')).toBe(plain('claude-sonnet-5-6-20261221')); expect(readPrices(null)).toEqual([]); expect(readPrices({ data: [null, {}, { id: 'a/b' }] })).toEqual([]); });
});

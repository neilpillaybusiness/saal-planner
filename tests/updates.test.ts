import { expect, it, vi } from 'vitest';
vi.hoisted(() => { const m = new Map<string, string>(); (globalThis as never as { localStorage: object }).localStorage = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k), clear: () => m.clear() }; });
import { MAKER } from '@/brand';
import { updatesItself } from '@/store/sync';
it('only a planner connected to the project itself updates without a press', () => { const repo = new URL(MAKER.code).pathname.slice(1); expect(updatesItself({ host: 'vercel', repo })).toBe(true); expect(updatesItself({ host: 'vercel', repo: repo.toUpperCase() })).toBe(true); expect(updatesItself({ host: 'vercel', repo: 'mira/my-planner' })).toBe(false); expect(updatesItself({ host: 'vercel', repo: null })).toBe(false); expect(updatesItself({ host: 'own', repo })).toBe(false); });

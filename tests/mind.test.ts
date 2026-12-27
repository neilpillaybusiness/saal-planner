import { describe, expect, it } from 'vitest';
import type { Log } from '../src/store/schema';
import { choose, eveningTiers, exportText, onThisDay, recentlyAnswered, search, toneFor, type Entry } from '../src/features/mind/journal.logic';
import { analyse, cohenD, type Input } from '../src/features/mind/patterns.logic';
import { advance, phaseAt, patternOf, sitMins, type Focus } from '../src/features/mind/sit.logic';
import { extractSteps, VERBS } from '../src/features/mind/steps.logic';
import { add } from '../src/lib/date';

const pool = Array.from({ length: 30 }, (_, i) => `q${i}`);

describe('journal questions', () => {
  it('is deterministic per date and differs between dates', () => {
    expect(choose([pool], '2027-01-04', 'm', 2, new Set())).toEqual(choose([pool], '2027-01-04', 'm', 2, new Set()));
    expect(choose([pool], '2027-01-04', 'm', 5, new Set())).not.toEqual(choose([pool], '2027-01-05', 'm', 5, new Set()));
  });
  it('never offers one answered in the past 14 days', () => {
    const entries = new Map<string, Entry>([['2027-01-01', { morning: { q1: 'yes', q2: '  ' } }], ['2026-12-01', { evening: { q3: 'old' } }]]);
    const recent = recentlyAnswered(entries, '2027-01-04');
    expect([...recent]).toEqual(['q1']);
    expect(choose([pool], '2027-01-04', 'm', 29, recent)).not.toContain('q1');
  });
  it('swaps in place and keeps answered ones', () => {
    const [a, b, c] = choose([pool], '2027-01-04', 'e', 3, new Set());
    const next = choose([pool], '2027-01-04', 'e', 3, new Set(), [], [b]);
    expect(next[0]).toBe(a); expect(next[2]).toBe(c); expect(next[1]).not.toBe(b);
    expect(choose([pool], '2027-01-04', 'e', 3, new Set(), ['q7'])).toContain('q7');
  });
  it('follows mood', () => {
    expect([toneFor(1), toneFor(3), toneFor(5), toneFor(undefined)]).toEqual(['low', 'any', 'good', 'any']);
    const tiers = eveningTiers([{ q: 'l', for: 'low' }, { q: 'a', for: 'any' }, { q: 'g', for: 'good' }], 'low');
    expect(choose(tiers, '2027-01-04', 'e', 1, new Set())).toEqual(['l']);
    expect(choose(tiers, '2027-01-04', 'e', 1, new Set(['l']))).toEqual(['a']);
  });
  it('searches, exports and looks back', () => {
    const entries = new Map<string, Entry>([['2027-01-04', { free: 'Walked along the river' }], ['2026-12-04', { good: ['soup'] }], ['2027-01-05', {}]]);
    expect(search(entries, 'river')[0].date).toBe('2027-01-04');
    expect(onThisDay(entries, '2027-01-04').map((x) => x.date)).toEqual(['2026-12-04']);
    const text = exportText(entries, (d) => d);
    expect(text).toContain('- soup'); expect(text).not.toContain('2027-01-05');
  });
});

describe('next steps', () => {
  const today = '2027-01-04'; // a Monday
  const run = (s: string) => extractSteps(s, today);
  it('reads bullets, numbers and boxes, and skips ticked ones', () => {
    expect(run('- call Asha\n* milk and bread\n2. send deck\n[ ] pay rent\n- [x] done thing').map((s) => s.text)).toEqual(['Call Asha', 'Milk and bread', 'Send deck', 'Pay rent']);
  });
  it('reads verbs and need-to phrases and strips the lead-in', () => {
    expect(run('We had a nice chat. I need to renew the passport. Book the dentist\nRemember to water the plants').map((s) => s.text)).toEqual(['Renew the passport', 'Book the dentist', 'Water the plants']);
    expect(run('The weather was good.\nEmail from Sam\nWe should not panic.')).toEqual([]);
  });
  it('detects simple dates', () => {
    expect(run('Email Ravi tomorrow')[0]).toEqual({ text: 'Email Ravi', due: '2027-01-05' });
    expect(run('Finish the draft by Friday.')[0]).toEqual({ text: 'Finish the draft', due: '2027-01-08' });
    expect(run('Today pay the bill')).toEqual([]);
    expect(run('- today pay the bill')[0]).toEqual({ text: 'Pay the bill', due: today });
    expect(run('- call Mum next Monday')[0].due).toBe('2027-01-11');
    expect(run('- send the Monday report to Jo')[0]).toEqual({ text: 'Send the Monday report to Jo' });
  });
  it('drops duplicates and has a broad verb list', () => {
    expect(run('- Call Asha\ncall asha.')).toHaveLength(1);
    expect(VERBS.size).toBeGreaterThan(150);
  });
});

describe('timers', () => {
  it('follows each pattern exactly', () => {
    const b = patternOf('478');
    expect(phaseAt(b, 0)).toMatchObject({ cue: 'In', count: 1, of: 4, level: 0 });
    expect(phaseAt(b, 4)).toMatchObject({ cue: 'Hold', count: 1, level: 1 });
    expect(phaseAt(b, 11)).toMatchObject({ cue: 'Out', of: 8 });
    expect(phaseAt(b, 19)).toMatchObject({ cue: 'In', cycle: 1 });
    expect(phaseAt(patternOf('resonance'), 5.5)?.cue).toBe('Out');
    expect(phaseAt(patternOf('silent'), 5)).toBeNull();
    expect([sitMins(30), sitMins(60), sitMins(299)]).toEqual([0, 1, 5]);
  });
  it('catches a focus timer up after the tab was away', () => {
    const f: Focus = { phase: 'work', startedAt: 0, paused: 0, work: 25, rest: 5 };
    expect(advance(f, 24 * 60_000).done).toBeUndefined();
    expect(advance(f, 27 * 60_000)).toMatchObject({ done: 25 * 60_000, focus: { phase: 'break', startedAt: 25 * 60_000 } });
    expect(advance(f, 90 * 60_000)).toEqual({ focus: null, done: 25 * 60_000 });
    expect(advance({ ...f, pausedAt: 60_000 }, 90 * 60_000).done).toBeUndefined();
  });
});

describe('patterns', () => {
  const log = (date: string, kind: string, v: object) => ({ id: `${date}:${kind}`, u: 1, date, kind, v }) as unknown as Log;
  const make = (good: number, bad: number): Input => {
    const logs: Log[] = [];
    for (let i = 0; i < good + bad; i++) { const d = add('2027-01-01', i); const g = i < good; logs.push(log(d, 'sleep', { bed: 23 * 60, wake: g ? 7 * 60 : 4 * 60 }), log(d, 'mood', { mood: g ? 4 : i % 2 ? 2 : 3 })); }
    return { logs, checks: [], workouts: [], habits: [], today: '2027-12-31', stepTarget: 8000, screenLimit: 180 };
  };
  it('reports a clear difference with both group sizes, after midnight handled', () => {
    const f = analyse(make(10, 8)).findings.find((x) => x.key === 'sleep/mood')!;
    expect(f.sentence).toBe('On 10 days after 7+ hours of sleep your mood averaged 4.0. On 8 days after shorter nights it was 2.5.');
  });
  it('stays quiet under 7 days a side and says how many are missing', () => {
    const r = analyse(make(10, 4));
    expect(r.findings.filter((x) => x.factor.id === 'sleep')).toEqual([]);
    expect(r.waiting.find((w) => w.factor.id === 'sleep')).toMatchObject({ needYes: 0, needNo: 3 });
  });
  it('measures effect size', () => {
    expect(cohenD([1, 2, 3], [1, 2, 3])).toBe(0);
    expect(cohenD([4, 5, 6], [1, 2, 3])).toBeCloseTo(3);
  });
});

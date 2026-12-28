import { describe, expect, it } from 'vitest';
import goals from '@/data/goals.json';
import { habitDays } from '@/lib/habitdays';
import { cardOn, isOn } from '@/lib/sections';
import { safeToSpend } from '@/features/money/money.logic';
describe('sections', () => { it('hides every card of a section that is off', () => { const s = { off: ['body', 'journal'] }; expect(['water', 'sleep', 'food', 'move', 'cycle', 'sit', 'notes'].some((c) => cardOn(s, c))).toBe(false); expect(['plan', 'tasks', 'ahead', 'money'].every((c) => cardOn(s, c))).toBe(true); expect(isOn(s, 'goals')).toBe(true); }); });
describe('habit days from their own words', () => {
  it('reads days and counts', () => { expect(habitDays('Save one work win every Friday')).toEqual({ days: [5] }); expect(habitDays('Read one page about investing weekly')).toEqual({ days: [], per: 1 }); expect(habitDays('Two fixed study evenings weekly')).toEqual({ days: [], per: 2 }); expect(habitDays('Study 30 minutes every weekday morning')).toEqual({ days: [1, 2, 3, 4, 5] }); expect(habitDays('Walk 15 minutes after dinner')).toEqual({ days: [] }); });
  it('never makes a weekly template daily', () => { for (const g of goals) if (/weekly|(mon|tues|wednes|thurs|fri|satur|sun)day/i.test(g.habit)) { const d = habitDays(g.habit); expect(d.days.length > 0 || !!d.per, g.habit).toBe(true); } });
});
describe('income from setup', () => { it('is used until real income arrives', () => { expect(safeToSpend([], [], [], '2027-01-01', 31000)).toMatchObject({ expected: 'usual', perDay: 1000 }); expect(safeToSpend([{ id: 'a', u: 1, date: '2027-01-01', amount: 62000, dir: 'in', cat: 'Salary' }], [], [], '2027-01-01', 31000)).toMatchObject({ expected: false, perDay: 2000 }); }); });

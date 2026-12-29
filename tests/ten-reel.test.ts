import {expect,it} from 'vitest';
import {understand} from '@/features/day/understand';
import {world} from './say/world';
it('recognizes the demo entry',()=> {
  const items=understand('Run 30 min, 2 glasses of water, buy shoes',world());
  expect(items.map(x=>x.kind)).toEqual(['workout','water','todo']);
  expect(items[0].make).toMatchObject({mins:30});
});

import { useEffect, useState } from 'react';
import type { Food, Idea } from './food';

// A glob, so a missing foods.json is simply an empty list and not a build error.
const files = import.meta.glob<{ default: unknown }>(['../../data/meals.json', '../../data/foods.json']);
const load = async <T,>(name: string): Promise<T[]> => {
  const f = files[`../../data/${name}.json`]; if (!f) return [];
  const d = (await f()).default; return Array.isArray(d) ? (d as T[]) : [];
};

export interface Lists { ideas: Idea[]; foods: Food[]; state: 'loading' | 'ready' | 'error' }
export function useFoodLists(): Lists {
  const [lists, set] = useState<Lists>({ ideas: [], foods: [], state: 'loading' });
  useEffect(() => {
    let live = true;
    Promise.all([load<Idea>('meals'), load<Food>('foods')]).then(([ideas, foods]) => live && set({ ideas, foods, state: 'ready' }), () => live && set({ ideas: [], foods: [], state: 'error' }));
    return () => { live = false; };
  }, []);
  return lists;
}

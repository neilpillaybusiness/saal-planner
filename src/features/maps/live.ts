import { useMemo } from 'react';
import type { Goal, MapNode, Task } from '@/store/schema';
import { getOne, patch, useStore } from '@/store/store';

/** An idea that became a to-do or a goal shows whether that is done, wherever it was ticked. */
export function resolve(n: MapNode, tasks: Record<string, Task>, goals: Record<string, Goal>): MapNode {
  const kids = n.kids.map((k) => resolve(k, tasks, goals)); const same = kids.every((k, i) => k === n.kids[i]); const t = n.task ? tasks[n.task] : undefined; const g = n.goal ? goals[n.goal] : undefined;
  if (!n.task && !n.goal) return same ? n : { ...n, kids };
  const task = t && !t.del ? n.task : undefined; const goal = g && !g.del ? n.goal : undefined; const done = task ? t!.done : goal ? g!.done : n.done;
  return same && task === n.task && goal === n.goal && done === n.done ? n : { ...n, kids, task, goal, done };
}
export function useLive(root: MapNode): MapNode { const tasks = useStore((s) => s.data.tasks); const goals = useStore((s) => s.data.goals); return useMemo(() => resolve(root, tasks, goals), [root, tasks, goals]); }
/** Ticks the to-do or goal behind an idea. False when there is none, and the map keeps the tick itself. */
export function tick(n: MapNode): boolean {
  const t = n.task && getOne('tasks', n.task); if (t) { patch('tasks', t.id, t.done ? { done: undefined, doneAt: undefined } : { done: 1, doneAt: Date.now() }); return true; }
  const g = n.goal && getOne('goals', n.goal); if (g) { patch('goals', g.id, { done: g.done ? undefined : 1 }); return true; } return false;
}

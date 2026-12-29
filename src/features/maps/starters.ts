import { YEAR } from '@/brand';
import { getAll, uid } from '@/store/store';
import { AREAS, type MapNode, type Slot } from '@/store/schema';
import { fromOutline } from './outline';

export interface Starter { id: string; name: string; hint: string; text: string }
export const STARTERS: Starter[] = [
  { id: 'year', name: 'My year', hint: 'What matters, and one thing under each', text: `My ${YEAR}\n  Health\n    Sleep\n    Move\n  Work\n    One thing to finish\n    One thing to stop\n  People\n    See more of\n  Money\n    Save for\n  Fun\n    Somewhere new` },
  { id: 'project', name: 'A project', hint: 'From the result back to the first step', text: 'The project\n  Done looks like\n    For me\n    For them\n  Steps\n    First\n    Next\n    Last\n  People\n    Who decides\n    Who helps\n  Could go wrong\n    What would stall it\n  Money and time\n    Budget\n    Deadline' },
  { id: 'decision', name: 'A decision', hint: 'Two roads, side by side', text: 'The decision\n  Option A\n    What I gain\n    What it costs\n  Option B\n    What I gain\n    What it costs\n  I do not know yet\n    Who to ask\n  How I will choose\n    Decide by' },
  { id: 'problem', name: 'A problem', hint: 'Causes first, then fixes', text: 'The problem\n  What happens\n    When\n    To whom\n  Why\n    First cause\n    And why is that?\n  Tried already\n    What it did\n  Could try\n    Small and today\n    Bigger' },
  { id: 'trip', name: 'A trip', hint: 'Tickets to packing', text: 'The trip\n  Getting there\n    Tickets\n  Staying\n    Book a room\n  Days out\n    Must see\n    If there is time\n  Packing\n    Documents\n    Chargers\n  Budget\n    Daily spend' },
  { id: 'learn', name: 'Something to learn', hint: 'A subject on one page', text: 'The subject\n  In one sentence\n  Main ideas\n    First\n    Second\n    Third\n  Words to know\n  Examples\n  I still do not get' },
  { id: 'event', name: 'An event', hint: 'A wedding, a party, a launch', text: 'The event\n  When and where\n    Date\n    Place\n  Guests\n    Must come\n    Would be nice\n  Food\n  To arrange\n    This week\n    The day before\n  Budget' },
];
export const starter = (s: Starter): MapNode => fromOutline(s.text, uid)!;
export const blank = (title: string): MapNode => ({ id: uid(), text: title.trim().slice(0, 200), kids: [] });
/** The goals already in the planner, by part of life, with their steps. Ticks stay in step both ways for the goals. */
export function fromGoals(): MapNode | undefined {
  const goals = getAll('goals'); if (!goals.length) return; const areas = AREAS.filter((a) => goals.some((g) => g.area === a.id));
  return { id: uid(), text: `My goals for ${YEAR}`, kids: areas.map((a) => ({ id: uid(), text: a.name, slot: a.slot as Slot, kids: goals.filter((g) => g.area === a.id).map((g) => ({ id: uid(), text: g.title, goal: g.id, kids: g.steps.map((s) => ({ id: uid(), text: s.text, kids: [], ...(s.done ? { done: 1 as const } : {}) })) })) })) };
}

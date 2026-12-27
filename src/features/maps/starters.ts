import { YEAR } from '@/brand';
import { uid } from '@/store/store';
import type { MapNode } from '@/store/schema';
import { fromOutline } from './outline';

export const STARTERS: { id: string; name: string; text: () => string }[] = [
  { id: 'blank', name: 'Blank', text: () => 'Main idea' },
  { id: 'year', name: 'My year', text: () => `My ${YEAR}\n  Health\n    Sleep\n    Move\n  Work\n    One thing to finish\n  People\n    See more of\n  Money\n    Save for\n  Fun\n    Somewhere new` },
  { id: 'decision', name: 'A decision', text: () => 'The decision\n  Option A\n    What I gain\n    What it costs\n  Option B\n    What I gain\n    What it costs\n  What I do not know yet\n    Who to ask\n  How I will choose\n    Decide by' },
  { id: 'project', name: 'A project', text: () => 'The project\n  Outcome\n    Done looks like\n  People\n    Who owns it\n  Steps\n    First\n    Next\n    Last\n  Risks\n    What could stall it\n  Money\n    Budget' },
  { id: 'trip', name: 'A trip', text: () => 'The trip\n  Getting there\n    Tickets\n  Staying\n    Book a room\n  Days out\n    Must see\n    If there is time\n  Packing\n    Documents\n    Chargers\n  Budget\n    Daily spend' },
];
export const starter = (id: string): MapNode => fromOutline((STARTERS.find((s) => s.id === id) ?? STARTERS[0]).text(), uid)!;

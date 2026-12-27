import type { Area } from '@/store/schema';

export const STARTERS: Record<Area, [name: string, tiny: string][]> = {
  body: [['Walk 20 minutes', 'Step outside for 5'], ['Stretch', 'One stretch'], ['Lights out by 11', 'Phone out of the room'], ['Drink water first thing', 'One sip']],
  mind: [['Sit quietly for 10 minutes', 'Three slow breaths'], ['Write three lines', 'One line'], ['No phone for the first 30 minutes', 'First 5 minutes']],
  work: [['Pick the one task that matters', 'Write it down'], ['One focused hour', '15 minutes'], ['Clear the inbox once', 'Answer one message']],
  money: [['Note what I spent', 'Note the biggest one'], ['No spend day', 'Wait a day before buying'], ['Check the accounts', 'Open the app']],
  love: [['Ask about their day', 'One question'], ['Phones away at dinner', 'First 10 minutes']],
  family: [['Call home', 'Send a voice note'], ['Play with the kids', '10 minutes']],
  fun: [['Make something', 'Open the box'], ['Time outdoors', 'Look at the sky'], ['Play music', 'One song']],
  growth: [['Read 20 pages', 'One page'], ['Practise a language', 'One lesson'], ['Learn something for work', '5 minutes']],
};
export const COLOUR_NAMES = ['Tomato', 'Marigold', 'Leaf', 'Cobalt', 'Aqua', 'Violet', 'Pink', 'Tangerine'];

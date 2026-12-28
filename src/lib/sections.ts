import type { Settings } from '@/store/schema';
/** Which menu section each Today card belongs to. Cards not listed are always available. */
export const CARD_SECTION: Record<string, string> = { habits: 'habits', water: 'body', sleep: 'body', food: 'body', move: 'body', cycle: 'body', money: 'money', read: 'library', sit: 'journal', notes: 'journal', mood: 'patterns' };
/** The one place that decides whether a section is switched on. */
export const isOn = (s: Pick<Settings, 'off'>, section: string) => !s.off.includes(section);
export const cardOn = (s: Pick<Settings, 'off'>, card: string) => !CARD_SECTION[card] || isOn(s, CARD_SECTION[card]);

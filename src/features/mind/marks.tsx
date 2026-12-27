import { CloudIcon, CloudLightningIcon, CloudFogIcon, CloudSunIcon, SunIcon } from '@phosphor-icons/react';

/** Mood as weather. Energy has no mark: its bar height is the mark. */
export const MOODS = ['Rough', 'Low', 'Okay', 'Good', 'Great'] as const;
export const ENERGY = ['Flat', 'Low', 'Steady', 'Up', 'Full'] as const;

const WEATHER = [CloudLightningIcon, CloudFogIcon, CloudIcon, CloudSunIcon, SunIcon];
export function MoodMark({ mood, size = 24 }: { mood: number; size?: number }) {
  const I = WEATHER[mood - 1];
  return <I size={size} weight="bold" aria-hidden />;
}

import type { Settings } from '@/store/schema';

export const ML_PER_FLOZ = 29.5735;
export const LB_PER_KG = 2.20462;
type U = Settings['units'];
const round = (n: number, d = 1) => Math.round(n * 10 ** d) / 10 ** d;

export const volume = (ml: number, u: U): { n: string; unit: string } => {
  if (u === 'imperial') return { n: String(Math.round(ml / ML_PER_FLOZ)), unit: 'fl oz' };
  return ml >= 1000 ? { n: String(round(ml / 1000, 2)), unit: ml === 1000 ? 'litre' : 'litres' } : { n: String(Math.round(ml)), unit: 'ml' };
};
export const vol = (ml: number, u: U) => { const v = volume(ml, u); return `${v.n} ${v.unit.startsWith('litre') ? 'L' : v.unit}`; };
export const toML = (n: number, u: U) => (u === 'imperial' ? n * ML_PER_FLOZ : n);
export const weightOut = (kg: number, u: U) => round(u === 'imperial' ? kg * LB_PER_KG : kg, 1);
export const weightIn = (n: number, u: U) => round(u === 'imperial' ? n / LB_PER_KG : n, 2);
export const weightUnit = (u: U) => (u === 'imperial' ? 'lb' : 'kg');

/** One glass: 250 ml, or 8 fl oz. */
export const glassML = (u: U) => (u === 'imperial' ? 8 * ML_PER_FLOZ : 250);
/** Whole glasses drunk. A few ml of slack absorbs the rounding of fl oz stored as ml. */
export const glasses = (ml: number, u: U) => Math.floor((ml + 3) / glassML(u));
/** "1.3 of 2.0 L" or "40 of 64 fl oz". */
export const volumeOf = (ml: number, target: number, u: U) => {
  if (u === 'imperial') return `${Math.round(ml / ML_PER_FLOZ)} of ${Math.round(target / ML_PER_FLOZ)} fl oz`;
  const l = (v: number) => { const n = round(v / 1000, 2); return Number.isInteger(n * 10) ? n.toFixed(1) : String(n); };
  return `${l(ml)} of ${l(target)} L`;
};

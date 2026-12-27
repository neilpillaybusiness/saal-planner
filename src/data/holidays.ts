import type { ISO } from '@/lib/date';
/**
 * Public holidays and main festivals for 2027.
 * India: central government (DoPT) list, checked against two published copies. Others: national rules.
 * `*` marks a date that depends on the moon being sighted.
 */
const LISTS: Record<string, string> = {
  IN: '01-14 Makar Sankranti|01-15 Pongal|01-26 Republic Day|02-19 Shivaji Jayanti|03-06 Maha Shivratri|03-10 Eid al-Fitr*|03-22 Holika Dahan|03-23 Holi|03-26 Good Friday|04-07 Gudi Padwa and Ugadi|04-14 Vaisakhi|04-15 Ram Navami|04-19 Mahavir Jayanti|05-17 Eid al-Adha*|05-20 Buddha Purnima|06-16 Muharram*|08-15 Independence Day|08-17 Raksha Bandhan|08-25 Janmashtami|09-04 Ganesh Chaturthi|09-12 Onam|10-02 Gandhi Jayanti|10-09 Dussehra|10-29 Diwali|10-31 Bhai Dooj|11-04 Chhath Puja|11-14 Guru Nanak Jayanti|12-25 Christmas Day',
  US: '01-01 New Year’s Day|01-18 Martin Luther King Jr. Day|02-15 Presidents’ Day|05-31 Memorial Day|06-19 Juneteenth|07-04 Independence Day|07-05 Independence Day, observed|09-06 Labor Day|10-11 Columbus Day|11-11 Veterans Day|11-25 Thanksgiving|12-24 Christmas, observed|12-25 Christmas Day',
  GB: '01-01 New Year’s Day|03-26 Good Friday|03-29 Easter Monday|05-03 Early May bank holiday|05-31 Spring bank holiday|08-30 Summer bank holiday|12-25 Christmas Day|12-26 Boxing Day|12-27 Christmas, substitute day|12-28 Boxing Day, substitute day',
  CA: '01-01 New Year’s Day|03-26 Good Friday|05-24 Victoria Day|07-01 Canada Day|09-06 Labour Day|09-30 Truth and Reconciliation Day|10-11 Thanksgiving|11-11 Remembrance Day|12-25 Christmas Day|12-26 Boxing Day',
  AU: '01-01 New Year’s Day|01-26 Australia Day|03-26 Good Friday|03-29 Easter Monday|04-25 Anzac Day|06-14 King’s Birthday, most states|12-25 Christmas Day|12-26 Boxing Day',
};
export const HOLIDAY_SETS = [{ id: '', name: 'None' }, { id: 'IN', name: 'India' }, { id: 'US', name: 'United States' }, { id: 'GB', name: 'England and Wales' }, { id: 'CA', name: 'Canada' }, { id: 'AU', name: 'Australia' }];
export const holidays = (set: string | undefined): Map<ISO, string> => new Map((LISTS[set ?? ''] ?? '').split('|').filter(Boolean).map((x) => [`2027-${x.slice(0, 5)}`, x.slice(6).replace('*', ' (expected)')]));
/** Best guess from the currency they use. */
export const setFor = (currency: string) => ({ INR: 'IN', USD: 'US', GBP: 'GB', CAD: 'CA', AUD: 'AU' } as Record<string, string>)[currency] ?? '';

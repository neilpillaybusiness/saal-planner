import { getSettings, useSettings } from '@/store/store';
export const money = (n: number, currency = getSettings().currency, compact = false) => new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : undefined, { style: 'currency', currency, maximumFractionDigits: Math.abs(n) >= 100 || Number.isInteger(n) ? 0 : 2, notation: compact ? 'compact' : 'standard' }).format(n);
export const useMoney = () => { const c = useSettings().currency; return (n: number, compact = false) => money(n, c, compact); };
export const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'AUD', 'CAD', 'SGD', 'JPY', 'CHF', 'ZAR', 'NZD', 'MYR', 'LKR', 'NPR', 'BDT', 'BRL', 'MXN', 'NGN', 'KES', 'PHP', 'IDR'];

/**
 * Pure pricing and availability rules, shared by the Angular app and the
 * server (`server/src`). No Angular imports here.
 */
import { Dacha, DateRange } from './models';
import { addDays, nightsBetween, parseIso, todayIso } from './util/format';

/** Platform fee taken from each booking; the rest goes to the host. */
export const COMMISSION = 0.1;

export function hostPayout(subtotal: number): number {
  return Math.round(subtotal * (1 - COMMISSION));
}

/** Next Friday (a week ahead if today is Friday) — dachas are mostly booked for weekends. */
export function nextFriday(from = todayIso()): string {
  const day = parseIso(from).getDay();
  return addDays(from, (5 - day + 7) % 7 || 7);
}

/** Friday and Saturday nights are charged at the weekend price. */
export function isWeekendNight(iso: string): boolean {
  const d = parseIso(iso).getDay();
  return d === 5 || d === 6;
}

export interface StayQuote {
  nights: number;
  weekdayNights: number;
  weekendNights: number;
  subtotal: number;
  /** Below the host's minimum stay. */
  tooShort: boolean;
}

type Priced = Pick<Dacha, 'pricePerNight' | 'weekendPrice' | 'minNights'>;

export function stayQuote(d: Priced, checkIn: string, checkOut: string): StayQuote {
  const nights = Math.max(0, nightsBetween(checkIn, checkOut));
  let weekendNights = 0;
  for (let i = 0; i < nights; i++) if (isWeekendNight(addDays(checkIn, i))) weekendNights++;
  const weekdayNights = nights - weekendNights;
  return {
    nights,
    weekdayNights,
    weekendNights,
    subtotal: weekdayNights * d.pricePerNight + weekendNights * d.weekendPrice,
    tooShort: nights < d.minNights,
  };
}

export function overlaps(r: DateRange, from: string, to: string): boolean {
  return from < r.to && to > r.from;
}

export function isFree(busy: DateRange[] | undefined, from: string, to: string): boolean {
  return !(busy ?? []).some((r) => overlaps(r, from, to));
}

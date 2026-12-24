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

export const DEAL_MIN = 5;
export const DEAL_MAX = 50;
/** How far ahead a host can set a discount. */
export const DEAL_DAYS_AHEAD = 180;

type WithDeals = Pick<Dacha, 'pricePerNight' | 'weekendPrice'> & { deals?: Dacha['deals'] };

/** Percent off for one night (0 when none). */
export function dealPct(d: { deals?: Dacha['deals'] }, iso: string): number {
  return d.deals?.[iso] ?? 0;
}

/** Price of one night before any discount. */
export function basePrice(d: WithDeals, iso: string): number {
  return isWeekendNight(iso) ? d.weekendPrice : d.pricePerNight;
}

/** Price of one night after the host's discount, rounded to 1 000 so‘m. */
export function nightPrice(d: WithDeals, iso: string): number {
  const pct = dealPct(d, iso);
  const base = basePrice(d, iso);
  return pct ? Math.round((base * (100 - pct)) / 100 / 1000) * 1000 : base;
}

/** Valid discounts only: whole percents 5–50, from today up to DEAL_DAYS_AHEAD. */
export function cleanDeals(deals: Record<string, number> | undefined, today = todayIso()): Record<string, number> {
  const last = addDays(today, DEAL_DAYS_AHEAD);
  const out: Record<string, number> = {};
  for (const [day, pct] of Object.entries(deals ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < today || day > last) continue;
    if (!Number.isInteger(pct) || pct < DEAL_MIN || pct > DEAL_MAX) continue;
    out[day] = pct;
  }
  return out;
}

/** Nearest discounted night from `from` on that is not booked, with the biggest discount ahead. */
export function upcomingDeal(d: { deals?: Dacha['deals'] }, busy?: DateRange[], from = todayIso()) {
  const days = Object.keys(d.deals ?? {})
    .filter((day) => day >= from && isFree(busy, day, addDays(day, 1)))
    .sort();
  if (!days.length) return null;
  return { day: days[0], pct: d.deals![days[0]], best: Math.max(...days.map((x) => d.deals![x])), count: days.length };
}

export interface StayQuote {
  nights: number;
  weekdayNights: number;
  weekendNights: number;
  /** What the guest pays for the nights, discounts applied. */
  subtotal: number;
  /** Saved by the host's discounts (0 when none). */
  discount: number;
  /** Nights that had a discount. */
  dealNights: number;
  /** Below the host's minimum stay. */
  tooShort: boolean;
}

type Priced = Pick<Dacha, 'pricePerNight' | 'weekendPrice' | 'minNights'> & { deals?: Dacha['deals'] };

export function stayQuote(d: Priced, checkIn: string, checkOut: string): StayQuote {
  const nights = Math.max(0, nightsBetween(checkIn, checkOut));
  let weekendNights = 0;
  let subtotal = 0;
  let dealNights = 0;
  for (let i = 0; i < nights; i++) {
    const day = addDays(checkIn, i);
    if (isWeekendNight(day)) weekendNights++;
    if (dealPct(d, day)) dealNights++;
    subtotal += nightPrice(d, day);
  }
  const weekdayNights = nights - weekendNights;
  const full = weekdayNights * d.pricePerNight + weekendNights * d.weekendPrice;
  return {
    nights,
    weekdayNights,
    weekendNights,
    subtotal,
    discount: full - subtotal,
    dealNights,
    tooShort: nights < d.minNights,
  };
}

export function overlaps(r: DateRange, from: string, to: string): boolean {
  return from < r.to && to > r.from;
}

export function isFree(busy: DateRange[] | undefined, from: string, to: string): boolean {
  return !(busy ?? []).some((r) => overlaps(r, from, to));
}

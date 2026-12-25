/**
 * Pure pricing and availability rules, shared by the Angular app and the
 * server (`server/src`). No Angular imports here.
 */
import { Dacha, DateRange } from './models';
import { addDays, nightsBetween, parseIso, todayIso } from './util/format';

/** Platform fee taken from each booking; the rest goes to the host. */
export const COMMISSION = 0.1;

/**
 * "Asoschi uy egasi": the first FOUNDER_HOSTS hosts pay FOUNDER_COMMISSION for
 * FOUNDER_MONTHS from the day their first listing goes live. The rate is fixed
 * on each booking when it is placed, so later changes never touch old bookings.
 */
export const FOUNDER_COMMISSION = 0.07;
export const FOUNDER_MONTHS = 3;
export const FOUNDER_HOSTS = 100;

/** The booking's fee rate; bookings made before rates were stored pay the standard one. */
export function rateOf(b: { commission?: number }): number {
  return b.commission ?? COMMISSION;
}

/** Fee rate for a booking placed now with a host whose founder period ends at `founderUntil`. */
export function commissionFor(founderUntil: string | Date | null | undefined, now = new Date()): number {
  return founderUntil && new Date(founderUntil).getTime() > now.getTime() ? FOUNDER_COMMISSION : COMMISSION;
}

/** End of the founder period that starts now. */
export function founderUntilFrom(start = new Date()): Date {
  const d = new Date(start);
  d.setMonth(d.getMonth() + FOUNDER_MONTHS);
  return d;
}

export function hostPayout(subtotal: number, rate = COMMISSION): number {
  return Math.round(subtotal * (1 - rate));
}

/** Our fee on a booking, so'm. */
export function feeOf(b: { subtotal: number; commission?: number }): number {
  return Math.round(b.subtotal * rateOf(b));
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

/** Host's own price for a date (holidays): limits and how far ahead. */
export const SPECIAL_MIN = 100_000;
export const SPECIAL_MAX = 50_000_000;
export const SPECIAL_DAYS_AHEAD = 365;

type WithDeals = Pick<Dacha, 'pricePerNight' | 'weekendPrice'> & { deals?: Dacha['deals']; prices?: Dacha['prices'] };

/** The host's own price for this night (0 when none). */
export function specialPrice(d: { prices?: Dacha['prices'] }, iso: string): number {
  return d.prices?.[iso] ?? 0;
}

/** Valid special prices only: 100 000 – 50 000 000 so‘m in whole thousands, from today up to SPECIAL_DAYS_AHEAD. */
export function cleanPrices(prices: Record<string, number> | undefined, today = todayIso()): Record<string, number> {
  const last = addDays(today, SPECIAL_DAYS_AHEAD);
  const out: Record<string, number> = {};
  for (const [day, v] of Object.entries(prices ?? {}).sort(([a], [b]) => a.localeCompare(b))) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day < today || day > last) continue;
    if (!Number.isFinite(v) || v < SPECIAL_MIN || v > SPECIAL_MAX) continue;
    out[day] = Math.round(v / 1000) * 1000;
  }
  return out;
}

/** Percent off for one night (0 when none). */
export function dealPct(d: { deals?: Dacha['deals'] }, iso: string): number {
  return d.deals?.[iso] ?? 0;
}

/** Price of one night before any discount: the host's special price, else weekday or weekend. */
export function basePrice(d: WithDeals, iso: string): number {
  return specialPrice(d, iso) || (isWeekendNight(iso) ? d.weekendPrice : d.pricePerNight);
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
  /** Nights at the host's special (holiday) price, and their price before discounts. */
  specialNights: number;
  specialTotal: number;
  /** Below the host's minimum stay. */
  tooShort: boolean;
}

type Priced = Pick<Dacha, 'pricePerNight' | 'weekendPrice' | 'minNights'> & { deals?: Dacha['deals']; prices?: Dacha['prices'] };

export function stayQuote(d: Priced, checkIn: string, checkOut: string): StayQuote {
  const nights = Math.max(0, nightsBetween(checkIn, checkOut));
  let weekendNights = 0;
  let subtotal = 0;
  let dealNights = 0;
  let specialNights = 0;
  let specialTotal = 0;
  for (let i = 0; i < nights; i++) {
    const day = addDays(checkIn, i);
    const special = specialPrice(d, day);
    if (special) {
      specialNights++;
      specialTotal += special;
    } else if (isWeekendNight(day)) weekendNights++;
    if (dealPct(d, day)) dealNights++;
    subtotal += nightPrice(d, day);
  }
  const weekdayNights = nights - weekendNights - specialNights;
  const full = weekdayNights * d.pricePerNight + weekendNights * d.weekendPrice + specialTotal;
  return {
    nights,
    weekdayNights,
    weekendNights,
    subtotal,
    discount: full - subtotal,
    dealNights,
    specialNights,
    specialTotal,
    tooShort: nights < d.minNights,
  };
}

export function overlaps(r: DateRange, from: string, to: string): boolean {
  return from < r.to && to > r.from;
}

export function isFree(busy: DateRange[] | undefined, from: string, to: string): boolean {
  return !(busy ?? []).some((r) => overlaps(r, from, to));
}

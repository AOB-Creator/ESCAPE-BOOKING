import { Injectable, computed, inject, signal } from '@angular/core';
import { REGION_NAMES } from '../data/mock-data';
import { DachaRepository } from '../data/repositories';
import { Dacha, DateRange, SearchCriteria } from '../models';
import { addDays, nightsBetween, parseIso, todayIso } from '../util/format';

export const PRICE_MIN = 500_000;
export const PRICE_MAX = 7_000_000;
export const PRICE_STEP = 100_000;

/** Next Friday (or today if it is Friday) — dachas are mostly booked for weekends. */
export function nextFriday(from = todayIso()): string {
  const day = parseIso(from).getDay();
  return addDays(from, (5 - day + 7) % 7 || 7);
}

export function defaultCriteria(): SearchCriteria {
  const checkIn = nextFriday();
  return {
    query: '',
    checkIn,
    checkOut: addDays(checkIn, 2),
    adults: 4,
    children: 2,
    minPrice: PRICE_MIN,
    maxPrice: PRICE_MAX,
    type: 'all',
    amenities: [],
  };
}

export function guestsOf(c: SearchCriteria) {
  return c.adults + c.children;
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

export function stayQuote(d: Dacha, checkIn: string, checkOut: string): StayQuote {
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

export function matches(dacha: Dacha, c: SearchCriteria): boolean {
  const q = c.query.trim().toLowerCase();
  if (q) {
    const hay = `${dacha.name} ${REGION_NAMES[dacha.region]} ${dacha.village}`.toLowerCase();
    const words = q.split(/[\s,]+/).filter(Boolean);
    if (!words.every((w) => hay.includes(w))) return false;
  }
  if (c.type !== 'all' && dacha.type !== c.type) return false;
  if (!c.amenities.every((a) => dacha.amenities.includes(a))) return false;
  if (dacha.maxGuests < guestsOf(c)) return false;
  return dacha.pricePerNight >= c.minPrice && dacha.pricePerNight <= c.maxPrice;
}

@Injectable({ providedIn: 'root' })
export class DachaStore {
  private repo = inject(DachaRepository);
  readonly dachas = signal<Dacha[]>([]);
  /** Booked / blocked date ranges per dacha id. */
  readonly busy = signal<Record<string, DateRange[]>>({});
  readonly criteria = signal<SearchCriteria>(defaultCriteria());
  /** Whether the user has run a search (vs. default browse). */
  readonly searched = signal(false);

  /** Matching dachas, free on the chosen dates first. */
  readonly matching = computed(() => this.dachas().filter((d) => matches(d, this.criteria())));
  readonly results = computed(() => this.matching().filter((d) => this.isFreeOnCriteria(d.id)));
  /** Matching, but already booked on the chosen dates. */
  readonly taken = computed(() => this.matching().filter((d) => !this.isFreeOnCriteria(d.id)));
  readonly popular = computed(() => [...this.dachas()].sort((a, b) => b.reviewsCount - a.reviewsCount));
  readonly allPrices = computed(() => this.dachas().map((d) => d.pricePerNight));

  constructor() {
    this.reload();
  }

  /** Re-reads listings and calendars (after a host edits a listing). */
  async reload() {
    const [list] = await Promise.all([this.repo.list(), this.refreshBusy()]);
    this.dachas.set(list);
  }

  async refreshBusy() {
    this.busy.set(await this.repo.busy());
  }

  isFreeOnCriteria(id: string): boolean {
    const c = this.criteria();
    return isFree(this.busy()[id], c.checkIn, c.checkOut);
  }

  search(c: SearchCriteria) {
    this.criteria.set(c);
    this.searched.set(true);
  }

  patch(p: Partial<SearchCriteria>) {
    this.criteria.update((c) => ({ ...c, ...p }));
  }
}

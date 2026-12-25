import { acceptsGuestType } from '../guest-types';
import { Injectable, computed, inject, signal } from '@angular/core';
import { REGION_NAMES } from '../data/mock-data';
import { DachaRepository } from '../data/repositories';
import { Dacha, DateRange, SearchCriteria, SortId } from '../models';
import { isFree, nextFriday, stayQuote, upcomingDeal } from '../pricing';
import { addDays } from '../util/format';

export { isFree, isWeekendNight, nextFriday, overlaps, stayQuote } from '../pricing';
export type { StayQuote } from '../pricing';

export const PRICE_MIN = 500_000;
export const PRICE_MAX = 7_000_000;
export const PRICE_STEP = 100_000;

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
    minBedrooms: 0,
  };
}

export function guestsOf(c: SearchCriteria) {
  return c.adults + c.children;
}

/** Lowercase without apostrophes, so "bostonliq" finds "Bo‘stonliq". */
export function fold(s: string): string {
  return s.toLowerCase().replace(/[‘’'`ʻʼ]/g, '');
}

export function matches(dacha: Dacha, c: SearchCriteria): boolean {
  const q = fold(c.query.trim());
  if (q) {
    const hay = fold(`${dacha.name} ${REGION_NAMES[dacha.region]} ${dacha.village}`);
    const words = q.split(/[\s,]+/).filter(Boolean);
    if (!words.every((w) => hay.includes(w))) return false;
  }
  if (c.type !== 'all' && dacha.type !== c.type) return false;
  if (!c.amenities.every((a) => dacha.amenities.includes(a))) return false;
  if (dacha.maxGuests < guestsOf(c)) return false;
  if (dacha.bedrooms < (c.minBedrooms ?? 0)) return false;
  if (c.dealsOnly && !upcomingDeal(dacha)) return false;
  if (!acceptsGuestType(dacha, c.guestType)) return false;
  return dacha.pricePerNight >= c.minPrice && dacha.pricePerNight <= c.maxPrice;
}

/** Icons are names from shared/icon. */
export const SORTS = [
  { id: 'recommended', label: 'Tavsiya etilgan', icon: 'sparkles' },
  { id: 'cheap', label: 'Avval arzonlari', icon: 'trending-down' },
  { id: 'expensive', label: 'Avval qimmatlari', icon: 'trending-up' },
  { id: 'rating', label: 'Reyting bo‘yicha', icon: 'star' },
] as const satisfies readonly { id: SortId; label: string; icon: string }[];

/** Recommended: verified first, then rating weighted by the number of reviews. Prices are for the chosen dates. */
export function sortDachas(list: Dacha[], sort: SortId, c: SearchCriteria): Dacha[] {
  const total = (d: Dacha) => stayQuote(d, c.checkIn, c.checkOut).subtotal || d.pricePerNight;
  const score = (d: Dacha) => (d.verified ? 1 : 0) + (d.rating * d.reviewsCount + 4.5 * 5) / (d.reviewsCount + 5);
  const by: Record<SortId, (a: Dacha, b: Dacha) => number> = {
    recommended: (a, b) => score(b) - score(a),
    cheap: (a, b) => total(a) - total(b),
    expensive: (a, b) => total(b) - total(a),
    rating: (a, b) => b.rating - a.rating || b.reviewsCount - a.reviewsCount,
  };
  return [...list].sort(by[sort]);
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
  readonly sort = signal<SortId>('recommended');
  readonly matching = computed(() => sortDachas(this.dachas().filter((d) => matches(d, this.criteria())), this.sort(), this.criteria()));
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

  reviews(id: string) {
    return this.repo.reviews(id);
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

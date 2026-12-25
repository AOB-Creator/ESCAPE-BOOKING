import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { HostRepository } from '../data/repositories';
import { Dacha, HostBooking, ListingStatus, HostTerms } from '../models';
import { addDays, todayIso } from '../util/format';
import { AuthStore } from './auth.store';
import { BookingStore } from './booking.store';
import { DachaStore } from './dacha.store';

import { COMMISSION, hostPayout, rateOf } from '../pricing';

export { COMMISSION, hostPayout } from '../pricing';

/** The host's share, plus a wheel item they hand over (paid back with the payout). */
export function hostShareOf(b: HostBooking): number {
  const p = b.booking.prize;
  return hostPayout(b.booking.subtotal, rateOf(b.booking)) + (p?.kind === 'item' && p.status !== 'cancelled' ? p.cost : 0);
}

@Injectable({ providedIn: 'root' })
export class HostStore {
  private repo = inject(HostRepository);
  private auth = inject(AuthStore);
  private dachas = inject(DachaStore);
  private guestBookings = inject(BookingStore);

  readonly listings = signal<Dacha[]>([]);
  readonly bookings = signal<HostBooking[]>([]);
  readonly loaded = signal(false);
  /** Fee rate for new bookings ("Asoschi uy egasi" 7% or the standard 10%). */
  readonly terms = signal<HostTerms>({ commission: COMMISSION });
  readonly rate = computed(() => this.terms().commission);
  readonly pct = computed(() => Math.round(this.terms().commission * 100));

  readonly upcoming = computed(() => this.bookings().filter((b) => b.booking.checkOut >= todayIso() && !b.arrived));
  readonly past = computed(() => this.bookings().filter((b) => b.booking.checkOut < todayIso() || b.arrived));
  /** Payout still to come for upcoming stays. */
  readonly expected = computed(() => this.upcoming().reduce((s, b) => s + hostShareOf(b), 0));
  /** Payout for stays where the guest arrived. */
  readonly earned = computed(() => this.past().reduce((s, b) => s + hostShareOf(b), 0));
  readonly active = computed(() => this.listings().filter((d) => d.status === 'published').length);
  readonly next = computed(() => this.upcoming().find((b) => b.booking.checkIn >= todayIso()) ?? this.upcoming()[0] ?? null);
  /** Booked nights over the next 30 days, across published listings. */
  readonly occupancy = computed(() => {
    const live = this.listings().filter((d) => d.status === 'published').map((d) => d.id);
    if (!live.length) return 0;
    const from = todayIso();
    const to = addDays(from, 30);
    let nights = 0;
    for (const { booking: b } of this.bookings()) {
      if (!live.includes(b.dachaId)) continue;
      for (let d = b.checkIn; d < b.checkOut; d = addDays(d, 1)) if (d >= from && d < to) nights++;
    }
    return Math.min(100, Math.round((nights / (live.length * 30)) * 100));
  });
  private names = computed(() => new Map(this.listings().map((d) => [d.id, d.name])));
  nameOf(b: HostBooking) {
    return this.names().get(b.booking.dachaId) ?? '';
  }

  constructor() {
    effect(() => {
      this.auth.user();
      this.load();
    });
  }

  async load() {
    const user = this.auth.user();
    if (!user) {
      this.listings.set([]);
      this.bookings.set([]);
      return;
    }
    const listings = await this.repo.listings(user.id);
    this.listings.set(listings);
    this.bookings.set(await this.repo.bookings(listings.map((d) => d.id)));
    await this.refreshTerms();
    this.loaded.set(true);
  }

  /** Called after a listing goes live (that can start the founder period). */
  async refreshTerms() {
    const user = this.auth.user();
    if (user) this.terms.set(await this.repo.terms(user.id).catch(() => ({ commission: COMMISSION })));
  }

  byId(id: string) {
    return this.listings().find((d) => d.id === id);
  }

  /** Creates the listing when `isNew`, otherwise updates it. */
  async save(dacha: Dacha, isNew: boolean, acceptOffer = false) {
    await (isNew ? this.repo.create(dacha, acceptOffer) : this.repo.update(dacha));
    if (acceptOffer) await this.auth.refresh();
    await Promise.all([this.load(), this.dachas.reload()]);
  }

  async setStatus(id: string, status: ListingStatus) {
    await this.repo.setStatus(id, status);
    await Promise.all([this.load(), this.dachas.reload()]);
  }

  uploadPhoto(dataUrl: string) {
    return this.repo.uploadPhoto(dataUrl);
  }

  async remove(id: string) {
    await this.repo.remove(id);
    await Promise.all([this.load(), this.dachas.reload()]);
  }

  blocks(id: string) {
    return this.repo.blocks(id);
  }

  async setDeals(id: string, deals: Record<string, number>) {
    const saved = await this.repo.setDeals(id, deals);
    this.listings.update((all) => all.map((d) => (d.id === id ? saved : d)));
    await this.dachas.reload();
  }

  async setPrices(id: string, prices: Record<string, number>) {
    const saved = await this.repo.setPrices(id, prices);
    this.listings.update((all) => all.map((d) => (d.id === id ? saved : d)));
    await this.dachas.reload();
  }

  async setBlocks(id: string, days: string[]) {
    await this.repo.setBlocks(id, days);
    await this.dachas.refreshBusy();
  }

  async cancelBooking(bookingId: string, reason: string) {
    const res = await this.repo.cancelBooking(bookingId, reason);
    await Promise.all([this.load(), this.dachas.refreshBusy()]);
    await this.guestBookings.reload();
    return res;
  }

  async confirmArrival(bookingId: string, code: string) {
    await this.repo.confirmArrival(bookingId, code);
    await this.load();
    // Credits points right away if the guest is signed in here (demo).
    await this.guestBookings.reload();
  }
}

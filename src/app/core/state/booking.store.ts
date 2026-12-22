import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { LocalStayStatusSource } from '../data/local-adapters';
import { BookingRepository, PaymentGateway, StayStatusSource } from '../data/repositories';
import { priceBreakdown } from '../loyalty';
import { Booking, Dacha, PaymentMethod } from '../models';
import { DachaStore, isFree, stayQuote } from './dacha.store';
import { AuthStore } from './auth.store';
import { LoyaltyStore } from './loyalty.store';

export interface BookingDraft {
  dacha: Dacha;
  checkIn: string;
  checkOut: string;
  guests: number;
  usePoints: boolean;
  paymentMethod: PaymentMethod;
}

@Injectable({ providedIn: 'root' })
export class BookingStore {
  private repo = inject(BookingRepository);
  private payments = inject(PaymentGateway);
  private stays = inject(StayStatusSource);
  private auth = inject(AuthStore);
  private loyalty = inject(LoyaltyStore);
  private dachas = inject(DachaStore);

  readonly bookings = signal<Booking[]>([]);
  readonly upcoming = computed(() => this.bookings().filter((b) => b.status === 'pending'));
  readonly past = computed(() => this.bookings().filter((b) => b.status !== 'pending'));

  constructor() {
    effect(() => {
      const user = this.auth.user();
      if (!user) return this.bookings.set([]);
      this.repo.list(user.id).then((list) => {
        this.bookings.set(list);
        this.syncStatuses();
      });
    });
  }

  async book(d: BookingDraft): Promise<{ ok: true; booking: Booking } | { ok: false; error: string }> {
    const user = this.auth.user();
    if (!user) return { ok: false, error: 'Avval tizimga kiring' };
    await this.loyalty.ready();

    const quote = stayQuote(d.dacha, d.checkIn, d.checkOut);
    if (quote.nights < 1) return { ok: false, error: 'Sanalarni tekshiring' };
    if (quote.tooShort) return { ok: false, error: `Kamida ${d.dacha.minNights} kecha bron qilinadi` };
    if (d.guests > d.dacha.maxGuests) return { ok: false, error: `Ko‘pi bilan ${d.dacha.maxGuests} mehmon` };
    await this.dachas.refreshBusy();
    if (!isFree(this.dachas.busy()[d.dacha.id], d.checkIn, d.checkOut)) {
      return { ok: false, error: 'Bu sanalarda dacha band. Boshqa sanani tanlang' };
    }
    const price = priceBreakdown(quote.subtotal, this.loyalty.balance(), d.usePoints);

    const payment = await this.payments.pay(d.paymentMethod, price.paid, d.dacha.id);
    if (!payment.ok) return { ok: false, error: payment.error ?? 'To‘lov amalga oshmadi' };

    const booking = await this.repo.create({
      userId: user.id,
      dachaId: d.dacha.id,
      checkIn: d.checkIn,
      checkOut: d.checkOut,
      nights: quote.nights,
      guests: d.guests,
      subtotal: price.subtotal,
      pointsUsed: price.pointsUsed,
      paid: price.paid,
      pointsEarned: price.pointsEarned,
      paymentMethod: d.paymentMethod,
    });
    await this.loyalty.spend(price.pointsUsed, d.dacha.name, booking.id);
    await this.loyalty.addPending(price.pointsEarned, d.dacha.name, booking.id);
    this.bookings.update((list) => [booking, ...list]);
    await this.dachas.refreshBusy();
    await this.syncStatuses();
    return { ok: true, booking };
  }

  /** Pulls arrival status (host confirmation later) and credits points for arrived guests. */
  async syncStatuses() {
    for (const b of this.bookings().filter((x) => x.status === 'pending')) {
      if (await this.stays.isCheckedIn(b)) await this.complete(b);
    }
  }

  /** Prototype only: simulate the host confirming arrival. */
  async demoCheckIn(b: Booking) {
    if (this.stays instanceof LocalStayStatusSource) this.stays.markCheckedIn(b.id);
    await this.syncStatuses();
  }

  private async complete(b: Booking) {
    const done = await this.repo.update({ ...b, status: 'completed' });
    await this.loyalty.credit(b.id);
    this.bookings.update((list) => list.map((x) => (x.id === b.id ? done : x)));
  }
}

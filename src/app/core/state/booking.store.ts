import { GuestType, acceptsGuestType } from '../guest-types';
import type { ProblemKind } from '../arrival';
import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { BookingRepository, SpinResult } from '../data/repositories';
import { Booking, Dacha, PaymentMethod, ReviewInput } from '../models';
import { DachaStore, isFree, stayQuote } from './dacha.store';
import { AuthStore } from './auth.store';
import { LoyaltyStore } from './loyalty.store';

export interface BookingDraft {
  dacha: Dacha;
  checkIn: string;
  checkOut: string;
  guests: number;
  guestType?: GuestType;
  usePoints: boolean;
  paymentMethod: PaymentMethod;
}

@Injectable({ providedIn: 'root' })
export class BookingStore {
  private repo = inject(BookingRepository);
  private auth = inject(AuthStore);
  private loyalty = inject(LoyaltyStore);
  private dachas = inject(DachaStore);

  readonly bookings = signal<Booking[]>([]);
  /** False until the first list for the signed-in user arrives. */
  readonly loaded = signal(false);
  readonly upcoming = computed(() => this.bookings().filter((b) => b.status === 'pending'));
  readonly past = computed(() => this.bookings().filter((b) => b.status === 'completed' || b.status === 'cancelled'));

  constructor() {
    effect(() => {
      this.auth.user();
      this.reload();
    });
  }

  /**
   * Checks what we can in the browser for quick feedback; the data source
   * prices the stay and holds the dates. With the server the booking comes
   * back `awaiting_payment` with a `checkoutUrl`; it is confirmed by the
   * payment provider, not by the browser.
   */
  async book(d: BookingDraft): Promise<{ ok: true; booking: Booking } | { ok: false; error: string }> {
    const user = this.auth.user();
    if (!user) return { ok: false, error: 'Avval tizimga kiring' };
    const quote = stayQuote(d.dacha, d.checkIn, d.checkOut);
    if (quote.nights < 1) return { ok: false, error: 'Sanalarni tekshiring' };
    if (quote.tooShort) return { ok: false, error: `Kamida ${d.dacha.minNights} kecha bron qilinadi` };
    if (d.guests > d.dacha.maxGuests) return { ok: false, error: `Ko‘pi bilan ${d.dacha.maxGuests} mehmon` };
    if (d.dacha.guestTypes?.length && !d.guestType) return { ok: false, error: 'Kimlar kelishini tanlang' };
    if (!acceptsGuestType(d.dacha, d.guestType)) return { ok: false, error: 'Bu dacha bunday mehmonlarni qabul qilmaydi' };
    if (!isFree(this.dachas.busy()[d.dacha.id], d.checkIn, d.checkOut)) {
      return { ok: false, error: 'Bu sanalarda dacha band. Boshqa sanani tanlang' };
    }
    try {
      const booking = await this.repo.create(user.id, {
        dachaId: d.dacha.id,
        checkIn: d.checkIn,
        checkOut: d.checkOut,
        guests: d.guests,
        ...(d.guestType ? { guestType: d.guestType } : {}),
        usePoints: d.usePoints,
        paymentMethod: d.paymentMethod,
      });
      this.bookings.update((list) => [booking, ...list]);
      await Promise.all([this.loyalty.refresh(), this.dachas.refreshBusy()]);
      return { ok: true, booking };
    } catch (err) {
      // Someone may have taken the dates meanwhile.
      this.dachas.refreshBusy();
      return { ok: false, error: (err as Error).message };
    }
  }

  /** Reloads bookings (arrivals complete there) and the points they released. */
  async reload() {
    const user = this.auth.user();
    if (!user) {
      this.loaded.set(false);
      return this.bookings.set([]);
    }
    try {
      this.bookings.set(await this.repo.list(user.id));
      this.loaded.set(true);
      await this.loyalty.refresh();
    } catch {
      /* offline: keep what we have */
    }
  }

  /** Guest cancels; returns the refund. */
  async cancel(b: Booking) {
    const res = await this.repo.cancel(b);
    this.bookings.update((list) => list.map((x) => (x.id === b.id ? res.booking : x)));
    await Promise.all([this.loyalty.refresh(), this.dachas.refreshBusy()]);
    return res;
  }

  /** "Muammo bor": the report freezes the host's payout. */
  async reportProblem(b: Booking, kind: ProblemKind, text: string) {
    const saved = await this.repo.reportProblem(b, kind, text);
    this.bookings.update((list) => list.map((x) => (x.id === b.id ? { ...x, ...saved } : x)));
  }

  /** Saves a review, then reloads scores so the dacha shows it. */
  async review(b: Booking, input: ReviewInput) {
    await this.repo.review(b, input);
    this.bookings.update((list) => list.map((x) => (x.id === b.id ? { ...x, reviewed: true } : x)));
    await this.dachas.reload();
  }

  /** Prize wheel: the result comes from the data source; the wheel only shows it. */
  async spin(b: Booking): Promise<SpinResult> {
    const res = await this.repo.spin(b);
    this.bookings.update((list) => list.map((x) => (x.id === b.id ? { ...x, canSpin: false, prize: res.prize } : x)));
    if (res.prize.kind === 'points') await this.loyalty.refresh();
    return res;
  }

  /** Demo only: act as if the host confirmed arrival. */
  async demoCheckIn(b: Booking) {
    await this.repo.demoArrive(b);
    await this.reload();
  }
}

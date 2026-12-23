import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { REGION_NAMES } from '../core/data/mock-data';
import { Booking } from '../core/models';
import { BookingStore } from '../core/state/booking.store';
import { DachaStore } from '../core/state/dacha.store';
import { Icon } from '../shared/icon';
import { NumPipe, RangePipe, SumPipe } from '../shared/pipes';

@Component({
  selector: 'app-bookings',
  imports: [RouterLink, Icon, NumPipe, RangePipe, SumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page page--tabs">
      <header class="page-head">
        <h1 class="h1">Bronlarim</h1>
      </header>

      @if (payResult(); as r) {
        <div class="pay-banner" [class.pay-banner--bad]="r === 'failed'" role="status">
          <app-icon [name]="r === 'paid' ? 'check' : 'info'" [size]="20" />
          <p>
            @switch (r) {
              @case ('paid') { To‘lov qabul qilindi. Bron tasdiqlandi, uy egasi siz bilan bog‘lanadi. }
              @case ('waiting') { To‘lov tekshirilmoqda… Odatda bir necha soniya. }
              @default { To‘lov amalga oshmadi yoki vaqti tugadi. Sanalar bo‘shatildi — qaytadan bron qilib ko‘ring. }
            }
          </p>
          <button type="button" class="link-btn meta" (click)="dismiss()" aria-label="Yopish">Yopish</button>
        </div>
      }

      @if (store.bookings().length) {
        <ul class="v-list v-list--grid">
          @for (b of store.bookings(); track b.id) {
            @let h = dacha(b);
            <li class="booking">
              <a class="booking__link" [routerLink]="['/dacha', b.dachaId]">
                <img class="booking__img" [src]="h?.photos?.[0]" alt="" loading="lazy" />
                <span class="booking__main">
                  <span class="booking__name">{{ h?.name }}</span>
                  <span class="meta">{{ place(b) }} · {{ b.checkIn | range: b.checkOut }} · {{ b.guests }} mehmon</span>
                  <span class="booking__total">{{ b.paid | sum }}</span>
                </span>
              </a>
              <div class="booking__foot">
                @if (b.status === 'awaiting_payment') {
                  <span class="pill pill--soft">To‘lov kutilmoqda@if (b.expiresAt) { · {{ time(b.expiresAt) }} gacha}</span>
                  @if (b.checkoutUrl) {
                    <a class="btn btn--primary btn--sm" [href]="b.checkoutUrl">To‘lash</a>
                  }
                } @else if (b.status === 'pending') {
                  <span class="pill pill--soft">Kutilmoqda · +{{ b.pointsEarned | num }} ball</span>
                  <button type="button" class="link-btn meta" (click)="store.demoCheckIn(b)"
                    title="Prototip: uy egasi kelganingizni tasdiqlashini taqlid qiladi">Demo: yetib keldim</button>
                } @else if (b.status === 'completed') {
                  <span class="pill pill--dark">Yakunlandi</span>
                  <span class="meta">+{{ b.pointsEarned | num }} ball hisoblandi</span>
                } @else {
                  <span class="pill pill--soft">Bekor qilingan</span>
                }
              </div>
            </li>
          }
        </ul>
      } @else {
        <div class="empty">
          <app-icon name="luggage" [size]="28" />
          <h2 class="h3">Hali bron yo‘q</h2>
          <p class="muted">Dacha tanlang va birinchi broningiz uchun ball oling</p>
          <a class="btn btn--primary" routerLink="/home">Dacha tanlash</a>
        </div>
      }
    </main>
  `,
  styles: `
    .pay-banner { display: flex; gap: 12px; align-items: flex-start; background: var(--soft); border-radius: 22px;
      padding: 14px 16px; margin-bottom: 16px; }
    .pay-banner p { margin: 0; flex: 1; }
    .pay-banner--bad { background: #fdecea; }
    .btn--sm { height: 36px; padding: 0 18px; font-size: 14px; }
  `,
})
export class Bookings {
  protected store = inject(BookingStore);
  private router = inject(Router);
  private query = toSignal(inject(ActivatedRoute).queryParamMap);
  /** Booking the payment page sent the guest back for. */
  private returned = computed(() => this.query()?.get('booking') ?? null);
  private checks = signal(0);

  protected payResult = computed<'paid' | 'waiting' | 'failed' | null>(() => {
    const id = this.returned();
    if (!id || !this.store.loaded()) return null;
    const b = this.store.bookings().find((x) => x.id === id);
    if (b?.status === 'pending' || b?.status === 'completed') return 'paid';
    if (b?.status === 'awaiting_payment' && this.checks() < 6) return 'waiting';
    return 'failed';
  });

  constructor() {
    // The provider's notification can arrive a moment after the guest is back: check a few times.
    let stopped = false;
    inject(DestroyRef).onDestroy(() => (stopped = true));
    (async () => {
      for (let i = 0; i < 6 && !stopped; i++) {
        await new Promise((r) => setTimeout(r, i ? 2500 : 0));
        if (stopped || !this.returned()) return;
        await this.store.reload();
        if (this.payResult() !== 'waiting') return;
        this.checks.set(i + 1);
      }
    })();
  }

  dismiss() {
    this.router.navigate([], { queryParams: {}, replaceUrl: true });
  }

  time(iso: string) {
    return new Date(iso).toLocaleTimeString('uz-UZ', { hour: '2-digit', minute: '2-digit', hour12: false });
  }
  private dachas = inject(DachaStore);
  private map = computed(() => new Map(this.dachas.dachas().map((h) => [h.id, h])));

  dacha(b: Booking) {
    return this.map().get(b.dachaId);
  }

  place(b: Booking) {
    const d = this.dacha(b);
    return d ? `${d.village}, ${REGION_NAMES[d.region]}` : '';
  }
}

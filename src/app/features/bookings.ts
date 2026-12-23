import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { REGION_NAMES } from '../core/data/mock-data';
import { navigatorLinks } from '../core/geo';
import { guestCancelQuote, policyTimeline } from '../core/cancellation';
import { Booking } from '../core/models';
import { AuthStore } from '../core/state/auth.store';
import { ToastStore } from '../core/state/toast.store';
import { formatSum, todayIso } from '../core/util/format';
import { BottomSheet } from '../shared/bottom-sheet';
import { BookingStore } from '../core/state/booking.store';
import { DachaStore } from '../core/state/dacha.store';
import { Icon } from '../shared/icon';
import { LongDatePipe, NumPipe, RangePipe, SumPipe } from '../shared/pipes';

@Component({
  selector: 'app-bookings',
  imports: [RouterLink, Icon, BottomSheet, NumPipe, RangePipe, SumPipe, LongDatePipe],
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
                  <span class="booking__actions">
                    @if (b.checkIn > today) {
                      <button type="button" class="link-btn meta" (click)="askCancel(b)">Bekor qilish</button>
                    }
                    <button type="button" class="link-btn meta" (click)="store.demoCheckIn(b)"
                      title="Prototip: uy egasi kelganingizni tasdiqlashini taqlid qiladi">Demo: yetib keldim</button>
                  </span>
                } @else if (b.status === 'completed') {
                  <span class="pill pill--dark">Yakunlandi</span>
                  <span class="meta">+{{ b.pointsEarned | num }} ball hisoblandi</span>
                } @else {
                  <span class="pill pill--soft">{{ b.cancelledBy === 'host' ? 'Uy egasi bekor qildi' : 'Bekor qilingan' }}</span>
                  @if (b.refund) {
                    <span class="meta">{{ b.refund | sum }} qaytarildi</span>
                  } @else if (b.paid && b.refund === 0) {
                    <span class="meta">Pul qaytarilmadi</span>
                  }
                }
              </div>
              @if (b.location) {
                <div class="booking__route">
                  <span class="meta"><app-icon name="map-pin" [size]="15" /> Aniq manzil ochildi</span>
                  <a class="btn btn--primary btn--sm" [href]="routeWeb(b)" target="_blank" rel="noopener" (click)="openNavigator($event, b)">
                    <app-icon name="navigation" [size]="16" /> Yandex Navigator
                  </a>
                </div>
              }
              @if (b.status === 'cancelled' && b.cancelReason) {
                <p class="meta booking__reason">Sabab: {{ b.cancelReason }}</p>
              }
            </li>
          }
        </ul>
      } @else if (store.loaded() || !auth.isSignedIn()) {
        <div class="empty">
          <app-icon name="luggage" [size]="28" />
          <h2 class="h3">Hali bron yo‘q</h2>
          <p class="muted">Dacha tanlang va birinchi broningiz uchun ball oling</p>
          <a class="btn btn--primary" routerLink="/home">Dacha tanlash</a>
        </div>
      }
    </main>

    <app-bottom-sheet [(open)]="cancelOpen" title="Bronni bekor qilish" label="Bronni bekor qilish">
      @if (cancelling(); as b) {
        <div class="stack">
          <p>{{ dacha(b)?.name }} · {{ b.checkIn | range: b.checkOut }}</p>
          <ul class="policy" aria-label="Bekor qilish qoidasi">
            @for (step of timeline(); track $index) {
              <li class="policy__row" [class.is-current]="step.refundShare === quote()?.refundShare">
                <span>{{ step.until ? (step.until | longDate) + ' gacha' : 'Undan keyin' }}</span>
                <strong>{{ step.refundShare ? step.refundShare * 100 + '% qaytariladi' : 'Qaytarilmaydi' }}</strong>
              </li>
            }
          </ul>
          @if (quote(); as q) {
            <div class="total-row">
              <span>Sizga qaytariladi</span>
              <span class="price-lg">{{ q.refund | sum }}</span>
            </div>
            @if (!q.refund) {
              <p class="error">Kelishga 3 kundan kam qoldi: pul qaytarilmaydi.</p>
            }
            <p class="meta">Pul to‘lov qilingan karta yoki hamyonga odatda 1–3 ish kunida qaytadi. Bu bron uchun ballar berilmaydi.
              <a routerLink="/legal/cancellation" (click)="cancelOpen.set(false)">Qoidalar</a></p>
          }
          @if (cancelError()) { <p class="error" role="alert">{{ cancelError() }}</p> }
        </div>
      }
      <div sheet-footer class="sheet__footer">
        <button type="button" class="btn btn--outline" (click)="cancelOpen.set(false)">Ortga</button>
        <button type="button" class="btn btn--primary" [disabled]="cancelBusy()" (click)="confirmCancel()">
          {{ cancelBusy() ? 'Bekor qilinmoqda…' : 'Bronni bekor qilish' }}
        </button>
      </div>
    </app-bottom-sheet>
  `,
  styles: `
    .pay-banner { display: flex; gap: 12px; align-items: flex-start; background: var(--soft); border-radius: 22px;
      padding: 14px 16px; margin-bottom: 16px; }
    .pay-banner p { margin: 0; flex: 1; }
    .pay-banner--bad { background: #fdecea; }
    .booking__foot .pill { white-space: nowrap; }
    .booking__actions { display: flex; gap: 14px; flex-wrap: wrap; justify-content: flex-end; }
    .booking__reason { margin: 8px 0 0; }
    .booking__route { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--line); }
    .booking__route .meta { display: inline-flex; align-items: center; gap: 6px; }
    .booking__route .btn { display: inline-flex; align-items: center; gap: 8px; }
    .policy { list-style: none; margin: 0; padding: 0; border: 1px solid var(--border); border-radius: 18px; }
    .policy__row { display: flex; justify-content: space-between; gap: 12px; padding: 12px 14px; color: var(--muted); }
    .policy__row + .policy__row { border-top: 1px solid var(--border); }
    .policy__row strong { font-weight: 500; text-align: right; }
    .policy__row.is-current { color: var(--text); }
    .policy__row.is-current strong { font-weight: 600; }
    .total-row { display: flex; justify-content: space-between; align-items: baseline; font-weight: 500; }
    .btn--sm { height: 36px; padding: 0 18px; font-size: 14px; }
  `,
})
export class Bookings {
  protected store = inject(BookingStore);
  protected auth = inject(AuthStore);
  private toast = inject(ToastStore);
  protected readonly today = todayIso();

  protected cancelOpen = signal(false);
  protected cancelling = signal<Booking | null>(null);
  protected cancelBusy = signal(false);
  protected cancelError = signal('');
  protected quote = computed(() => {
    const b = this.cancelling();
    return b ? guestCancelQuote(b) : null;
  });
  protected timeline = computed(() => {
    const b = this.cancelling();
    return b ? policyTimeline(b.checkIn).filter((x) => !x.until || x.until >= this.today) : [];
  });

  askCancel(b: Booking) {
    this.cancelling.set(b);
    this.cancelError.set('');
    this.cancelOpen.set(true);
  }

  async confirmCancel() {
    const b = this.cancelling();
    if (!b) return;
    this.cancelBusy.set(true);
    this.cancelError.set('');
    try {
      const res = await this.store.cancel(b);
      this.cancelOpen.set(false);
      this.toast.show(res.refund ? `Bron bekor qilindi. ${formatSum(res.refund)} qaytariladi` : 'Bron bekor qilindi');
    } catch (err) {
      this.cancelError.set((err as Error).message);
    }
    this.cancelBusy.set(false);
  }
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

  routeWeb(b: Booking) {
    return b.location ? navigatorLinks(b.location).web : '';
  }

  /**
   * Phones: open the Yandex Navigator app; if it is not installed the page is still visible a moment
   * later, so open the route in Yandex Maps instead. Computers follow the link to Yandex Maps.
   */
  openNavigator(e: MouseEvent, b: Booking) {
    if (!b.location || !matchMedia('(pointer: coarse)').matches) return;
    e.preventDefault();
    const links = navigatorLinks(b.location);
    const fallback = setTimeout(() => {
      if (document.visibilityState === 'visible') location.href = links.web;
    }, 1600);
    document.addEventListener('visibilitychange', () => clearTimeout(fallback), { once: true });
    location.href = links.app;
  }

  place(b: Booking) {
    const d = this.dacha(b);
    return d ? `${d.village}, ${REGION_NAMES[d.region]}` : '';
  }
}

import { PrizeWheel } from '../shared/prize-wheel';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { policyTimeline } from '../core/cancellation';
import { MAX_REDEEM_SHARE, pct, priceBreakdown } from '../core/loyalty';
import { Booking, Dacha, PaymentMethod } from '../core/models';
import { BookingStore } from '../core/state/booking.store';
import { LoyaltyStore } from '../core/state/loyalty.store';
import { DachaStore, guestsOf, stayQuote } from '../core/state/dacha.store';
import { addDays, todayIso } from '../core/util/format';
import { DateField } from '../shared/date-field';
import { GuestField } from '../shared/guest-picker';
import { GuestTypePicker } from '../shared/guest-type-picker';
import { acceptsGuestType } from '../core/guest-types';
import { dealPct, nightPrice } from '../core/pricing';
import { BottomSheet } from '../shared/bottom-sheet';
import { Icon } from '../shared/icon';
import { LongDatePipe, SumPipe, PhotoPipe } from '../shared/pipes';

@Component({
  selector: 'app-booking-sheet',
  imports: [PrizeWheel, GuestField, GuestTypePicker, PhotoPipe, DateField, FormsModule, RouterLink, BottomSheet, Icon, SumPipe, LongDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-bottom-sheet [(open)]="open" [title]="done() ? '' : 'Bronni tasdiqlash'" label="Bron tasdiqlandi">
      @if (!done()) {
        <div class="stack">
          <div class="bk-dacha">
            <img [src]="dacha().photos[0] | photo: 200" alt="" class="bk-hotel__img" />
            <div>
              <p class="bk-hotel__name">{{ dacha().name }}</p>
              <p class="meta">{{ dacha().maxGuests }} kishigacha · {{ dacha().bedrooms }} yotoqxona</p>
            </div>
          </div>

          <app-date-field [inline]="true" [checkIn]="checkIn()" [checkOut]="checkOut()" [busy]="dachas.busy()[dacha().id]"
            [priceOf]="priceOf()" [dealOf]="dealOf()" [minNights]="dacha().minNights" (rangeChange)="dachas.patch($event)" />
          <app-guest-field [inline]="true" [adults]="dachas.criteria().adults" [children]="dachas.criteria().children" [max]="dacha().maxGuests"
            (guestsChange)="dachas.patch($event)" />
          @if (dacha().guestTypes?.length) {
            <div class="bk-gt">
              <p class="bk-gt__label">Kimlar keladi?</p>
              <app-guest-type-picker [value]="guestType()" [allowed]="dacha().guestTypes" (pick)="dachas.patch({ guestType: $event })" />
              @if (guestType() === 'family' && dacha().houseRules?.marriageCert) {
                <p class="bk-gt__note"><app-icon name="info" [size]="14" /> Kelganda nikoh guvohnomasi so‘raladi</p>
              }
            </div>
          }
          <dl class="rows">
            @if (quote().weekdayNights) {
              <div class="rows__row"><dt>{{ quote().weekdayNights }} kecha × {{ dacha().pricePerNight | sum }}</dt><dd>{{ quote().weekdayNights * dacha().pricePerNight | sum }}</dd></div>
            }
            @if (quote().weekendNights) {
              <div class="rows__row"><dt>{{ quote().weekendNights }} dam olish × {{ dacha().weekendPrice | sum }}</dt><dd>{{ quote().weekendNights * dacha().weekendPrice | sum }}</dd></div>
            }
            @if (quote().specialNights) {
              <div class="rows__row"><dt>{{ quote().specialNights }} kecha, bayram narxi</dt><dd>{{ quote().specialTotal | sum }}</dd></div>
            }
            @if (quote().discount) {
              <div class="rows__row is-deal"><dt>Chegirma ({{ quote().dealNights }} kecha)</dt><dd>−{{ quote().discount | sum }}</dd></div>
            }
            <div class="rows__row"><dt>Depozit (joyida, qaytariladi)</dt><dd>{{ dacha().deposit | sum }}</dd></div>
          </dl>

          @if (walletUsable()) {
            <div class="wallet-row">
              <span class="wallet-row__icon"><app-icon name="wallet" [size]="20" /></span>
              <span class="wallet-row__main">
                <span>Keshbekdan to‘lash</span>
                <span class="meta">Hamyonda {{ loyalty.balance() | sum }} · bronning {{ capPct }} igacha</span>
              </span>
              <button type="button" role="switch" class="switch" aria-label="Keshbekdan to‘lash"
                [attr.aria-checked]="useWallet()" (click)="useWallet.set(!useWallet())"><span class="switch__thumb"></span></button>
            </div>
          }
          @if (price().pointsUsed) {
            <div class="rows__row wallet-minus"><span>Keshbek</span><span>−{{ price().pointsUsed | sum }}</span></div>
          }
          <div class="total-row">
            <span>To‘lanadi</span>
            <span class="price-lg">{{ price().paid | sum }}</span>
          </div>
          <div class="points-box">
            <app-icon name="gift" [size]="20" />
            <p>Bu bron uchun <strong>+{{ price().pointsEarned | sum }} keshbek</strong> ({{ ratePct() }}). Dam olib bo‘lgach hamyoningizga tushadi va keyingi bronda ishlatasiz.</p>
          </div>

          <fieldset class="field">
            <legend class="field__label">To‘lov usuli</legend>
            <div class="chip-wrap" role="radiogroup" aria-label="To‘lov usuli">
              @for (m of methods; track m.id) {
                <button type="button" role="radio" class="chip" [class.is-active]="method() === m.id"
                  [attr.aria-checked]="method() === m.id" (click)="method.set(m.id)">{{ m.label }}</button>
              }
            </div>
          </fieldset>
          <p class="meta pay-note">
            @if (freeUntil(); as f) {
              {{ f | longDate }} gacha bepul bekor qilish mumkin.
            } @else {
              Kelishga oz qoldi: bekor qilinsa, pul to‘liq qaytmaydi.
            }
            <a routerLink="/legal/cancellation" (click)="open.set(false)">Qoidalar</a>.
            To‘lov xavfsiz sahifada amalga oshiriladi, sanalar {{ holdMinutes }} daqiqa siz uchun band turadi.
          </p>
          @if (error()) {
            <p class="error" role="alert">{{ error() }}</p>
          }
        </div>
      } @else if (done(); as b) {
        <div class="success" role="status">
          <span class="success__icon"><app-icon name="check" [size]="34" [stroke]="2" /></span>
          <h2 class="h2">Bron tasdiqlandi</h2>
          <p class="muted">
            {{ dacha().name }}, {{ b.nights }} kecha. Uy egasi {{ dacha().host.name }} siz bilan bog‘lanadi.
            Dam olib bo‘lgach {{ b.pointsEarned | sum }} keshbek hamyoningizga tushadi.
          </p>
          @if (b.canSpin) {
            @if (wheel()) {
              <app-prize-wheel [booking]="b" (closed)="wheel.set(false); open.set(false)" />
            } @else {
              <button type="button" class="spin-gift" (click)="wheel.set(true)">
                <span aria-hidden="true">🎡</span>
                <span><strong>Sizga bitta bepul aylantirish!</strong><br /><small>Kola, go‘sht yoki bonus yutib oling</small></span>
              </button>
            }
          }
        </div>
      }

      <div sheet-footer class="sheet__footer">
        @if (!done()) {
          <button type="button" class="btn btn--primary btn--block" [disabled]="busy() || nights() < 1 || guests() > dacha().maxGuests || needsType()" (click)="pay()">
            {{ busy() ? 'To‘lov sahifasi ochilmoqda…' : (price().paid | sum) + ' to‘lash' }}
          </button>
        } @else {
          <button type="button" class="btn btn--outline" (click)="open.set(false)">Yopish</button>
          <button type="button" class="btn btn--primary" (click)="goBookings()">Bronlarim</button>
        }
      </div>
    </app-bottom-sheet>
  `,
  styles: `
    .bk-dacha { display: flex; gap: 12px; align-items: center; }
    .bk-hotel__img { width: 64px; height: 64px; border-radius: 14px; object-fit: cover; background: var(--soft); }
    .bk-hotel__name { margin: 0 0 2px; font-weight: 500; }
    .date-inline { border: 0; background: none; color: inherit; font: inherit; text-align: right; padding: 0; }
    .points-box { display: flex; gap: 12px; align-items: flex-start; background: var(--soft); border-radius: 22px; padding: 14px 16px; }
    .points-box p { margin: 0; }
    .points-box strong { font-weight: 600; }
    .wallet-row { display: flex; gap: 12px; align-items: center; border: 1px solid var(--border); border-radius: 18px; padding: 12px 14px; }
    .wallet-row__icon { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; background: var(--soft); flex-shrink: 0; }
    .wallet-row__main { flex: 1; display: grid; gap: 2px; min-width: 0; }
    .wallet-minus { display: flex; justify-content: space-between; color: var(--success, #1a7f37); font-weight: 500; }
    .total-row { display: flex; justify-content: space-between; align-items: baseline; font-weight: 500; }
    .pay-note { margin: -6px 0 0; }
    .success { text-align: center; padding: 18px 8px 8px; }
    .spin-gift { display: flex; align-items: center; gap: 12px; width: 100%; margin-top: 14px; padding: 14px 16px; border: 0; border-radius: 20px;
      background: linear-gradient(100deg, #fff4e6, #ffe9a8); font: inherit; color: inherit; text-align: left; cursor: pointer; }
    .spin-gift > span:first-child { font-size: 32px; line-height: 1; }
    .spin-gift small { color: var(--muted); font-size: 13px; }
    .success__icon { display: inline-grid; place-items: center; width: 76px; height: 76px; border-radius: 50%;
      background: var(--text); color: var(--bg); margin-bottom: 16px; }
    .success .h2 { margin: 0 0 8px; }
  `,
})
export class BookingSheet {
  readonly open = model(false);
  readonly dacha = input.required<Dacha>();

  protected dachas = inject(DachaStore);
  private bookings = inject(BookingStore);
  private router = inject(Router);

  protected readonly today = todayIso();
  protected readonly holdMinutes = 15;
  protected readonly methods: { id: PaymentMethod; label: string }[] = [
    { id: 'payme', label: 'Payme' },
    { id: 'click', label: 'Click' },
    { id: 'uzum', label: 'Uzum' },
    { id: 'card', label: 'Uzcard/Humo' },
  ];

  protected priceOf = computed(() => {
    const d = this.dacha();
    return (iso: string) => nightPrice(d, iso);
  });
  protected dealOf = computed(() => {
    const d = this.dacha();
    return d.deals ? (iso: string) => dealPct(d, iso) : null;
  });
  protected checkIn = computed(() => this.dachas.criteria().checkIn);
  protected checkOut = computed(() => this.dachas.criteria().checkOut);
  protected guests = computed(() => guestsOf(this.dachas.criteria()));
  /** The searched guest type, if this dacha takes it. */
  protected guestType = computed(() => {
    const t = this.dachas.criteria().guestType;
    return acceptsGuestType(this.dacha(), t) ? t : undefined;
  });
  protected needsType = computed(() => !!this.dacha().guestTypes?.length && !this.guestType());
  protected quote = computed(() => stayQuote(this.dacha(), this.checkIn(), this.checkOut()));
  protected nights = computed(() => this.quote().nights);
  /** Last day a full refund is possible, if not already past. */
  protected freeUntil = computed(() => {
    const first = policyTimeline(this.checkIn())[0].until!;
    return first >= this.today ? first : null;
  });
  protected method = signal<PaymentMethod>('payme');
  protected busy = signal(false);
  protected done = signal<Booking | null>(null);
  protected wheel = signal(false);
  protected error = signal('');
  protected loyalty = inject(LoyaltyStore);
  protected readonly capPct = pct(MAX_REDEEM_SHARE);
  /** Pay part of the price from the cashback wallet; on by default when there is money on it. */
  protected useWallet = signal(true);
  protected walletUsable = computed(() => this.loyalty.balance() > 0 && this.quote().subtotal > 0);
  protected price = computed(() =>
    priceBreakdown(this.quote().subtotal, this.loyalty.balance(), this.useWallet(), this.loyalty.account().stays),
  );
  protected ratePct = computed(() => pct(this.loyalty.rate()));

  constructor() {
    effect(() => {
      if (this.open()) untracked(() => {
        this.done.set(null);
        this.wheel.set(false);
        this.error.set('');
        this.busy.set(false);
      });
    });
  }



  async pay() {
    this.busy.set(true);
    this.error.set('');
    const res = await this.bookings.book({
      dacha: this.dacha(),
      checkIn: this.checkIn(),
      checkOut: this.checkOut(),
      guests: this.guests(),
      guestType: this.guestType(),
      usePoints: this.useWallet() && this.price().pointsUsed > 0,
      paymentMethod: this.method(),
    });
    if (res.ok && res.booking.status === 'awaiting_payment' && res.booking.checkoutUrl) {
      // The provider's page takes the payment and sends the guest back to /bookings.
      location.assign(res.booking.checkoutUrl);
      return;
    }
    this.busy.set(false);
    if (res.ok) this.done.set(res.booking);
    else this.error.set(res.error);
  }

  goBookings() {
    this.open.set(false);
    this.router.navigateByUrl('/bookings');
  }
}

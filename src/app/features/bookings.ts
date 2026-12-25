import { PrizeWheel } from '../shared/prize-wheel';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { REGION_NAMES } from '../core/data/mock-data';
import { navigatorLinks } from '../core/geo';
import { guestCancelQuote, policyTimeline } from '../core/cancellation';
import { Booking, RatingBreakdown } from '../core/models';
import { PROBLEM_KINDS, PROBLEM_TEXT_MIN, type ProblemKind } from '../core/arrival';
import { environment } from '../../environments/environment';
import { MAX_REVIEW_TEXT, RATING_KEYS, RATING_LABELS, REVIEW_WINDOW_DAYS } from '../core/reviews';
import { AuthStore } from '../core/state/auth.store';
import { ToastStore } from '../core/state/toast.store';
import { addDays, formatPhone, formatSum, todayIso } from '../core/util/format';
import { BottomSheet } from '../shared/bottom-sheet';
import { BookingStore } from '../core/state/booking.store';
import { DachaStore } from '../core/state/dacha.store';
import { Icon } from '../shared/icon';
import { LongDatePipe, RangePipe, SumPipe } from '../shared/pipes';

@Component({
  selector: 'app-bookings',
  imports: [RouterLink, Icon, BottomSheet, RangePipe, SumPipe, LongDatePipe, PrizeWheel],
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
        <ul class="v-list v-list--grid bk-list">
          @for (b of store.bookings(); track b.id) {
            @let h = dacha(b);
            <li class="booking">
              <a class="booking__link" [routerLink]="['/dacha', b.dachaId]">
                <img class="booking__img" [src]="h?.photos?.[0] ?? b.stay?.photo" alt="" loading="lazy" />
                <span class="booking__main">
                  <span class="booking__name">{{ h?.name ?? b.stay?.name }}</span>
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
                  <span class="pill pill--soft">Kutilmoqda · +{{ b.pointsEarned | sum }} keshbek</span>
                  <span class="booking__actions">
                    @if (b.checkIn > today) {
                      <button type="button" class="link-btn meta" (click)="askCancel(b)">Bekor qilish</button>
                    }
                    @if (canReport(b)) {
                      <button type="button" class="link-btn meta booking__problem-btn" (click)="askProblem(b)">Muammo bor</button>
                    }
                    <button type="button" class="link-btn meta" (click)="store.demoCheckIn(b)"
                      title="Prototip: uy egasi kelganingizni tasdiqlashini taqlid qiladi">Demo: yetib keldim</button>
                  </span>
                } @else if (b.status === 'completed') {
                  <span class="pill pill--dark">Yakunlandi · +{{ b.pointsEarned | sum }} keshbek</span>
                  @if (b.reviewed) {
                    <span class="meta"><app-icon name="check" [size]="14" /> Sharh yozildi</span>
                  } @else if (canReview(b)) {
                    <button type="button" class="btn btn--outline btn--sm" (click)="askReview(b)">
                      <app-icon name="star" [size]="15" /> Sharh yozish
                    </button>
                  }
                } @else {
                  <span class="pill pill--soft">{{ b.cancelledBy === 'host' ? 'Uy egasi bekor qildi' : 'Bekor qilingan' }}</span>
                  @if (b.refund) {
                    <span class="meta">{{ b.refund | sum }} qaytarildi</span>
                  } @else if (b.paid && b.refund === 0) {
                    <span class="meta">Pul qaytarilmadi</span>
                  }
                }
              </div>
              @if (b.canSpin) {
                <button type="button" class="spin-cta" (click)="openWheel(b)">
                  <span class="spin-cta__icon" aria-hidden="true">🎡</span>
                  <span class="spin-cta__text"><strong>Barabanni aylantiring</strong><span>Kola, go‘sht yoki bonus yutib oling — bepul</span></span>
                  <app-icon name="chevron-right" [size]="18" />
                </button>
              } @else if (b.prize && b.prize.kind !== 'none') {
                <div class="prize-row" [class.is-off]="b.prize.status === 'cancelled'">
                  <span class="prize-row__icon" aria-hidden="true">{{ b.prize.emoji }}</span>
                  <span class="prize-row__text">
                    <strong>{{ b.prize.title }}</strong>
                    <span class="meta">{{ prizeNote(b) }}</span>
                  </span>
                </div>
              }
              @if (b.location) {
                <div class="booking__route">
                  <span class="meta"><app-icon name="map-pin" [size]="15" /> Aniq manzil ochildi</span>
                  <a class="btn btn--primary btn--sm" [href]="routeWeb(b)" target="_blank" rel="noopener" (click)="openNavigator($event, b)">
                    <app-icon name="navigation" [size]="16" /> Yandex Navigator
                  </a>
                </div>
              }
              @if (b.problem; as p) {
                <div class="problem-note" [class.is-done]="!!p.resolution">
                  <app-icon [name]="p.resolution ? 'check' : 'info'" [size]="16" />
                  <span>
                    @if (!p.resolution) {
                      <strong>Murojaatingiz qabul qilindi:</strong> {{ problemLabel(p.kind) }}. Uy egasiga pul o‘tkazilmaydi.
                      Escape 3 ish kuni ichida qaror qabul qiladi va siz bilan bog‘lanadi.
                    } @else if (p.resolution === 'refunded') {
                      <strong>Murojaat ko‘rib chiqildi:</strong> pulingiz to‘liq qaytariladi.
                    } @else {
                      <strong>Murojaat ko‘rib chiqildi:</strong> muammo tasdiqlanmadi, to‘lov uy egasiga o‘tkazildi.
                    }
                  </span>
                </div>
              }
              @if (b.hostPhones?.length) {
                <p class="booking__phones"><span class="meta">Dacha bilan bog‘lanish:</span>
                  @for (p of b.hostPhones; track p; let i = $index) {
                    <a [href]="'tel:' + p" [attr.aria-label]="(i === 0 ? 'Uy egasi' : 'Zaxira raqam') + ' ' + p"><app-icon name="phone" [size]="14" /> {{ phone(p) }}</a>
                  }
                </p>
              }
              @if (b.arrivalCode && !b.problem) {
                <div class="arr-code">
                  <span class="arr-code__digits" aria-label="Kelish kodi">{{ b.arrivalCode }}</span>
                  <span class="arr-code__text"><strong>Kelish kodi.</strong> Uyga kirib, hammasi e’londagidek bo‘lsa, kodni uy egasiga ayting.
                    Muammo bo‘lsa, kodni bermang va Escape’ga yozing: uy egasi pulni koddan keyingina oladi.</span>
                </div>
              }
              @if (b.status === 'cancelled' && b.cancelReason) {
                <p class="meta booking__reason">Sabab: {{ b.cancelReason }}</p>
              }
              @if (b.status === 'cancelled' && b.cancelledBy === 'host' && b.checkIn >= today) {
                <div class="host-cancel">
                  <p><app-icon name="shield-check" [size]="16" /><span>Uy egasi bekor qilgani uchun pulingiz <strong>to‘liq qaytariladi</strong>{{ b.refund ? ': ' + (b.refund | sum) : '' }}.</span></p>
                  <button type="button" class="btn btn--primary btn--sm" (click)="findOther(b)">Shu sanalarga boshqa dacha topish</button>
                </div>
              }
            </li>
          }
        </ul>
      } @else if (store.loaded() || !auth.isSignedIn()) {
        <div class="empty">
          <app-icon name="luggage" [size]="28" />
          <h2 class="h3">Hali bron yo‘q</h2>
          <p class="muted">Dacha tanlang: har bronda 1% dan 3% gacha keshbek qaytadi</p>
          <a class="btn btn--primary" routerLink="/home">Dacha tanlash</a>
        </div>
      }
    </main>

    <app-bottom-sheet [(open)]="wheelOpen" title="Omad barabani" label="Omad barabani">
      @if (spinning(); as b) {
        <app-prize-wheel [booking]="b" (closed)="wheelOpen.set(false)" />
      }
    </app-bottom-sheet>

    <app-bottom-sheet [(open)]="reviewOpen" title="Sharh yozish" label="Sharh yozish">
      @if (reviewing(); as b) {
        <div class="stack">
          <p>{{ dacha(b)?.name ?? b.stay?.name }} · {{ b.checkIn | range: b.checkOut }}</p>
          @for (k of ratingKeys; track k) {
            <div class="rate-row" role="radiogroup" [attr.aria-label]="ratingLabels[k]">
              <span>{{ ratingLabels[k] }}</span>
              <span class="rate-row__stars">
                @for (s of [1, 2, 3, 4, 5]; track s) {
                  <button type="button" role="radio" class="rate-star" [class.is-on]="s <= scores()[k]"
                    [attr.aria-checked]="s === scores()[k]" [attr.aria-label]="s + ' yulduz'" (click)="setScore(k, s)">
                    <app-icon name="star" [size]="24" class="filled" />
                  </button>
                }
              </span>
            </div>
          }
          <label class="field">
            <span class="field__label field__label--sm">Fikringiz (ixtiyoriy)</span>
            <textarea class="input review-text" rows="4" [attr.maxlength]="maxText" placeholder="Nima yoqdi? Boshqa mehmonlar nimani bilishi kerak?"
              [value]="reviewText()" (input)="reviewText.set($any($event.target).value)"></textarea>
          </label>
          <p class="meta">Sharhingiz ismingiz bilan dacha sahifasida ko‘rinadi. Telefon raqamingiz ko‘rsatilmaydi.</p>
          @if (reviewError()) { <p class="error" role="alert">{{ reviewError() }}</p> }
        </div>
      }
      <div sheet-footer class="sheet__footer">
        <button type="button" class="btn btn--outline" (click)="reviewOpen.set(false)">Ortga</button>
        <button type="button" class="btn btn--primary" [disabled]="reviewBusy() || !scoresDone()" (click)="sendReview()">
          {{ reviewBusy() ? 'Yuborilmoqda…' : 'Yuborish' }}
        </button>
      </div>
    </app-bottom-sheet>

    <app-bottom-sheet [(open)]="problemOpen" title="Muammo bor" label="Muammo haqida xabar berish">
      @if (problemFor(); as b) {
        <div class="stack">
          <p>{{ dacha(b)?.name ?? b.stay?.name }} · {{ b.checkIn | range: b.checkOut }}</p>
          <p class="meta">Murojaatdan keyin uy egasiga pul o‘tkazilmaydi. Escape ikkala tomonni eshitib, 3 ish kuni ichida
            pulni qaytarish yoki muqobil dacha haqida qaror qabul qiladi. Kelish kodini uy egasiga bermang.</p>
          <div class="problem-kinds" role="radiogroup" aria-label="Muammo turi">
            @for (k of problemKinds; track k.id) {
              <button type="button" role="radio" class="chip" [class.is-active]="problemKind() === k.id" [attr.aria-checked]="problemKind() === k.id"
                (click)="problemKind.set(k.id)">{{ k.label }}</button>
            }
          </div>
          <label class="field">
            <span class="field__label">Nima bo‘ldi?</span>
            <textarea class="input" rows="4" maxlength="1000" placeholder="Masalan: basseyn ishlamayapti, uy egasi yana 500 ming so‘rayapti"
              [value]="problemText()" (input)="problemText.set($any($event.target).value)"></textarea>
          </label>
          <p class="meta">Rasm yoki videoni Escape operatori so‘raganda yuborasiz.</p>
          @if (problemError()) {
            <p class="error" role="alert">{{ problemError() }}</p>
          }
        </div>
      }
      <div sheet-footer class="sheet__footer">
        <button type="button" class="btn btn--outline" (click)="problemOpen.set(false)">Yopish</button>
        <button type="button" class="btn btn--primary" [disabled]="!problemKind() || problemText().trim().length < problemMin || problemBusy()"
          (click)="sendProblem()">Yuborish</button>
      </div>
    </app-bottom-sheet>

    <app-bottom-sheet [(open)]="cancelOpen" title="Bronni bekor qilish" label="Bronni bekor qilish">
      @if (cancelling(); as b) {
        <div class="stack">
          <p>{{ dacha(b)?.name ?? b.stay?.name }} · {{ b.checkIn | range: b.checkOut }}</p>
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
    .booking__actions { display: flex; gap: 6px 16px; flex-wrap: wrap; justify-content: flex-end; margin-left: auto; }
    .booking__actions .link-btn { white-space: nowrap; }
    .booking__reason { margin: 8px 0 0; }
    .spin-cta { display: flex; align-items: center; gap: 12px; width: 100%; margin-top: 12px; padding: 12px 14px; border: 0; border-radius: 18px;
      background: linear-gradient(100deg, #fff4e6, #ffe9a8); color: var(--text); font: inherit; text-align: left; cursor: pointer; }
    .spin-cta:hover { filter: brightness(0.98); }
    .spin-cta__icon { font-size: 28px; line-height: 1; animation: spin-wobble 3s ease-in-out infinite; }
    @keyframes spin-wobble { 0%, 80%, 100% { transform: rotate(0); } 88% { transform: rotate(-18deg); } 94% { transform: rotate(12deg); } }
    @media (prefers-reduced-motion: reduce) { .spin-cta__icon { animation: none; } }
    .spin-cta__text { flex: 1; display: flex; flex-direction: column; min-width: 0; }
    .spin-cta__text span { font-size: 13px; color: var(--muted); }
    .prize-row { display: flex; align-items: center; gap: 12px; margin-top: 12px; padding: 10px 14px; border-radius: 18px; background: #fff4e6; }
    .prize-row.is-off { background: var(--soft); opacity: 0.7; }
    .prize-row.is-off strong { text-decoration: line-through; }
    .prize-row__icon { font-size: 26px; line-height: 1; }
    .prize-row__text { display: flex; flex-direction: column; min-width: 0; }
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
    .booking__foot .btn--sm { display: inline-flex; align-items: center; gap: 6px; }
    .booking__foot .meta { display: inline-flex; align-items: center; gap: 4px; }
    .rate-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .rate-row__stars { display: flex; }
    .rate-star { border: 0; background: none; padding: 3px; cursor: pointer; color: var(--border); line-height: 0; }
    .rate-star.is-on { color: #ffb400; }
    .review-text { width: 100%; min-height: 96px; padding: 12px 14px; border-radius: 16px; resize: vertical; font: inherit; }
    .btn--sm { height: 36px; padding: 0 18px; font-size: 14px; }
  `,
})
export class Bookings {
  protected store = inject(BookingStore);
  protected auth = inject(AuthStore);
  private toast = inject(ToastStore);
  protected readonly today = todayIso();

  protected wheelOpen = signal(false);
  /** The booking being spun; follows the store so the result shows after the spin. */
  private spinId = signal<string | null>(null);
  protected spinning = computed(() => this.store.bookings().find((b) => b.id === this.spinId()) ?? null);

  protected openWheel(b: Booking) {
    this.spinId.set(b.id);
    this.wheelOpen.set(true);
  }

  protected prizeNote(b: Booking) {
    const p = b.prize!;
    if (p.status === 'cancelled') return 'Bron bekor qilingani uchun sovg‘a ham bekor bo‘ldi';
    if (p.kind === 'points') return p.status === 'won' ? 'Baraban sovg‘asi · dam olgach hamyonga tushadi' : 'Baraban sovg‘asi · hamyonga tushdi';
    return p.status === 'won' ? 'Baraban sovg‘asi · uy egasi kelganingizda beradi' : 'Baraban sovg‘asi · topshirildi';
  }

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

  protected readonly ratingKeys = RATING_KEYS;
  protected readonly ratingLabels = RATING_LABELS;
  protected readonly maxText = MAX_REVIEW_TEXT;
  protected reviewOpen = signal(false);
  protected reviewing = signal<Booking | null>(null);
  protected scores = signal<RatingBreakdown>({ cleanliness: 0, communication: 0, location: 0, value: 0 });
  protected scoresDone = computed(() => RATING_KEYS.every((k) => this.scores()[k] > 0));
  protected reviewText = signal('');
  protected reviewBusy = signal(false);
  protected reviewError = signal('');

  canReview(b: Booking) {
    return b.status === 'completed' && !b.reviewed && addDays(b.checkOut, REVIEW_WINDOW_DAYS) >= this.today;
  }

  askReview(b: Booking) {
    this.reviewing.set(b);
    this.scores.set({ cleanliness: 0, communication: 0, location: 0, value: 0 });
    this.reviewText.set('');
    this.reviewError.set('');
    this.reviewOpen.set(true);
  }

  setScore(k: keyof RatingBreakdown, s: number) {
    this.scores.update((x) => ({ ...x, [k]: s }));
  }

  async sendReview() {
    const b = this.reviewing();
    if (!b || !this.scoresDone()) return;
    this.reviewBusy.set(true);
    this.reviewError.set('');
    try {
      await this.store.review(b, { scores: this.scores(), text: this.reviewText().trim() });
      this.reviewOpen.set(false);
      this.toast.show('Rahmat! Sharhingiz qo‘shildi');
    } catch (err) {
      this.reviewError.set((err as Error).message);
    }
    this.reviewBusy.set(false);
  }

  protected readonly problemKinds = (Object.keys(PROBLEM_KINDS) as ProblemKind[]).map((id) => ({ id, label: PROBLEM_KINDS[id] }));
  protected readonly problemMin = PROBLEM_TEXT_MIN;
  protected problemOpen = signal(false);
  protected problemFor = signal<Booking | null>(null);
  protected problemKind = signal<ProblemKind | null>(null);
  protected problemText = signal('');
  protected problemError = signal('');
  protected problemBusy = signal(false);

  /** From check-in day (any time in the demo) while the stay is not confirmed. */
  canReport(b: Booking) {
    return b.status === 'pending' && !b.problem && (!environment.server || b.checkIn <= this.today);
  }

  problemLabel(kind: ProblemKind) {
    return PROBLEM_KINDS[kind];
  }

  askProblem(b: Booking) {
    this.problemFor.set(b);
    this.problemKind.set(null);
    this.problemText.set('');
    this.problemError.set('');
    this.problemOpen.set(true);
  }

  async sendProblem() {
    const b = this.problemFor();
    const kind = this.problemKind();
    if (!b || !kind) return;
    this.problemBusy.set(true);
    this.problemError.set('');
    try {
      await this.store.reportProblem(b, kind, this.problemText().trim());
      this.problemOpen.set(false);
      this.toast.show('Murojaat yuborildi. To‘lov uy egasiga o‘tmaydi, Escape siz bilan bog‘lanadi');
    } catch (err) {
      this.problemError.set((err as Error).message);
    }
    this.problemBusy.set(false);
  }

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

  /** The host let the guest down: same dates, same party, other dachas. */
  phone(p: string) {
    return formatPhone(p);
  }

  findOther(b: Booking) {
    this.dachas.patch({ checkIn: b.checkIn, checkOut: b.checkOut, adults: b.guests, children: 0 });
    this.router.navigate(['/results']);
  }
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
    const d = this.dacha(b) ?? b.stay;
    return d ? `${d.village}, ${REGION_NAMES[d.region]}` : '';
  }
}

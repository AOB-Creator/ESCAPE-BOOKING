import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Location } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AMENITY_LABELS, REGIONS, REGION_NAMES } from '../core/data/mock-data';
import { pointsForPayment } from '../core/loyalty';
import { FavoritesStore } from '../core/state/favorites.store';
import { DachaStore, guestsOf, stayQuote } from '../core/state/dacha.store';
import { ToastStore } from '../core/state/toast.store';
import { addDays, todayIso } from '../core/util/format';
import { AMENITY_ICONS, Icon } from '../shared/icon';
import { LongDatePipe, NumPipe, SumPipe } from '../shared/pipes';
import { policyTimeline } from '../core/cancellation';
import { SiteHeader } from '../shared/site-header';
import { DachaMap } from '../shared/dacha-map';
import { dachaPoint } from '../core/geo';
import { Stepper } from '../shared/stepper';
import { BookingSheet } from './booking-sheet';

@Component({
  selector: 'app-dacha-detail',
  imports: [FormsModule, RouterLink, Icon, SumPipe, NumPipe, LongDatePipe, BookingSheet, SiteHeader, Stepper, DachaMap],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-site-header />
    @if (dacha(); as h) {
      <main class="detail">
        <div class="hero only-mobile">
          <img [src]="h.photos[0]" [alt]="h.name" class="hero__img" />
          <div class="hero__actions">
            <button type="button" class="icon-btn icon-btn--lg" aria-label="Orqaga" (click)="back()">
              <app-icon name="chevron-left" [size]="22" />
            </button>
            <span class="hero__right">
              <button type="button" class="icon-btn icon-btn--lg fav-btn" [class.is-active]="isFav()"
                [attr.aria-pressed]="isFav()" [attr.aria-label]="isFav() ? 'Sevimlilardan olib tashlash' : 'Sevimlilarga qo‘shish'"
                (click)="favorites.toggle(h.id)">
                <app-icon name="heart" [size]="22" [class.filled]="isFav()" />
              </button>
              <button type="button" class="icon-btn icon-btn--lg" aria-label="Ulashish" (click)="share()">
                <app-icon name="share" [size]="20" />
              </button>
            </span>
          </div>
        </div>

        <div class="detail__wrap">
        <div class="detail-top only-desktop">
          <button type="button" class="back-link" (click)="back()">
            <app-icon name="chevron-left" [size]="18" /> Orqaga
          </button>
          <div class="detail-top__row">
            <div>
              <h1 class="h1 detail-top__title">{{ h.name }}</h1>
              <p class="muted detail-top__meta">
                <app-icon name="star" [size]="16" class="filled star" /> {{ h.reviewsCount ? h.rating.toFixed(2) + ' · ' + h.reviewsCount + ' sharh' : 'Yangi e’lon' }} ·
                {{ place() }} · Toshkentdan {{ fromTashkent() }} km@if (h.verified) { · Tekshirilgan }
              </p>
            </div>
            <span class="hero__right">
              <button type="button" class="chip fav-btn" [class.is-active]="isFav()" [attr.aria-pressed]="isFav()"
                (click)="favorites.toggle(h.id)">
                <app-icon name="heart" [size]="18" [class.filled]="isFav()" /> {{ isFav() ? 'Saqlangan' : 'Saqlash' }}
              </button>
              <button type="button" class="chip" (click)="share()">
                <app-icon name="share" [size]="18" /> Ulashish
              </button>
            </span>
          </div>
        </div>

        <ul class="gallery only-desktop" aria-label="Rasmlar">
          @for (p of h.photos; track $index; let i = $index; let last = $last) {
            <li class="gallery__item" [class.thumb--more]="last">
              <img [src]="p" [alt]="i === 0 ? h.name : ''" />
              @if (last) {
                <span>+{{ h.photosTotal - h.photos.length + 1 }} rasm</span>
              }
            </li>
          }
        </ul>

        <div class="detail__grid">
        <article class="detail__sheet">
          <div class="detail__head only-mobile">
            <h1 class="h2">{{ h.name }}</h1>
            <p class="detail__price"><span class="price-lg">{{ h.pricePerNight | sum }}</span><span class="muted">/kecha</span></p>
          </div>
          <p class="muted detail__loc only-mobile">{{ place() }} · Toshkentdan {{ fromTashkent() }} km@if (h.verified) { · Tekshirilgan }</p>
          <p class="pill pill--soft points-pill only-mobile">
            <app-icon name="gift" [size]="16" /> Bu bron uchun +{{ points() | num }} ball
          </p>

          <ul class="thumbs only-mobile" aria-label="Rasmlar">
            @for (p of h.photos; track $index; let last = $last) {
              <li class="thumb" [class.thumb--more]="last">
                <img [src]="p" alt="" loading="lazy" />
                @if (last) {
                  <span>+{{ h.photosTotal - h.photos.length + 1 }}</span>
                }
              </li>
            }
          </ul>

          <section class="section" aria-labelledby="details-h">
            <h2 class="section__title" id="details-h">Dacha haqida</h2>
            <ul class="facts">
              <li class="fact"><app-icon name="users" [size]="16" /> {{ h.maxGuests }} mehmongacha</li>
              <li class="fact"><app-icon name="door-open" [size]="16" /> {{ h.bedrooms }} yotoqxona</li>
              <li class="fact"><app-icon name="bed" [size]="16" /> {{ h.beds }} karavot</li>
              <li class="fact"><app-icon name="bath" [size]="16" /> {{ h.baths }} hammom</li>
              <li class="fact"><app-icon name="area" [size]="16" /> {{ h.areaM2 }} m²</li>
            </ul>
            <p class="desc" [class.desc--clamped]="!expanded()" id="desc">{{ h.description }}</p>
            <button type="button" class="link-btn" aria-controls="desc" [attr.aria-expanded]="expanded()"
              (click)="expanded.set(!expanded())">{{ expanded() ? 'Yopish' : 'Batafsil' }}</button>
          </section>

          <section class="section" aria-labelledby="amen-h">
            <h2 class="section__title" id="amen-h">Qulayliklar</h2>
            <ul class="amenities">
              @for (a of h.amenities; track a) {
                <li class="amenity"><app-icon [name]="amenityIcons[a]" [size]="20" /> {{ amenityLabels[a] }}</li>
              }
            </ul>
          </section>

          <section class="section" aria-labelledby="price-h">
            <h2 class="section__title" id="price-h">Narxlar</h2>
            <dl class="rows rows--card">
              <div class="rows__row"><dt>Ish kunlari</dt><dd>{{ h.pricePerNight | sum }}</dd></div>
              <div class="rows__row"><dt>Juma va shanba</dt><dd>{{ h.weekendPrice | sum }}</dd></div>
              <div class="rows__row"><dt>Eng kam muddat</dt><dd>{{ h.minNights }} kecha</dd></div>
              <div class="rows__row"><dt>Depozit</dt><dd>{{ h.deposit | sum }}</dd></div>
            </dl>
            <p class="meta note">Narxlar bir kecha uchun. Depozit kelganda uy egasiga beriladi va ketishda qaytariladi.</p>
          </section>

          <section class="section" aria-labelledby="rules-h">
            <h2 class="section__title" id="rules-h">Qoidalar</h2>
            <ul class="rules">
              <li><app-icon name="clock" [size]="18" /> Kelish {{ h.checkInTime }} dan, ketish {{ h.checkOutTime }} gacha</li>
              @for (r of h.rules; track r) {
                <li><app-icon name="info" [size]="18" /> {{ r }}</li>
              }
            </ul>
          </section>

          <section class="section" aria-labelledby="cancel-h">
            <h2 class="section__title" id="cancel-h">Bekor qilish</h2>
            <dl class="rows rows--card">
              @for (step of policy(); track $index) {
                <div class="rows__row">
                  <dt>{{ step.until ? (step.until | longDate) + ' gacha' : 'Undan keyin' }}</dt>
                  <dd>{{ step.refundShare ? step.refundShare * 100 + '% qaytariladi' : 'Qaytarilmaydi' }}</dd>
                </div>
              }
            </dl>
            <p class="meta note">Tanlangan sanalar uchun. Uy egasi bekor qilsa, pul to‘liq qaytariladi.
              <a routerLink="/legal/cancellation">Batafsil</a></p>
          </section>

          <section class="section" aria-labelledby="loc-h">
            <h2 class="section__title" id="loc-h">Joylashuv</h2>
            <app-dacha-map class="detail-map" mode="area" [point]="point()" [label]="'Taxminiy joylashuv: ' + place()" />
            <p class="meta note"><app-icon name="map-pin" [size]="16" /> {{ place() }} · Toshkentdan {{ fromTashkent() }} km.
              Aniq manzil va yo‘l xaritasi bron tasdiqlangach yuboriladi.</p>
          </section>

          <section class="section" aria-labelledby="host-h">
            <h2 class="section__title" id="host-h">Uy egasi</h2>
            <div class="host">
              <span class="avatar-sm host__avatar" aria-hidden="true">{{ h.host.name[0] }}</span>
              <div>
                <p class="host__name">{{ h.host.name }}</p>
                <p class="meta">{{ h.host.since }}-yildan beri · odatda {{ h.host.responseMins }} daqiqada javob beradi</p>
                @if (h.host.verified) {
                  <p class="meta host__ok"><app-icon name="shield-check" [size]="16" /> Telefon va pasport tekshirilgan</p>
                }
              </div>
            </div>
            <p class="meta note">Uy egasining raqami bron tasdiqlangach ko‘rsatiladi.</p>
          </section>

          <section class="section" aria-labelledby="rating-h">
            <h2 class="section__title" id="rating-h">Reyting va sharhlar</h2>
            @if (!h.reviewsCount) {
              <p class="muted">Bu yangi e’lon — hali sharh yo‘q. Birinchi mehmon bo‘ling.</p>
            } @else {
            <p class="big-rating">
              <app-icon name="star" [size]="22" class="filled star" />
              <span>{{ h.rating.toFixed(2) }}</span>
              <span class="muted">· {{ h.reviewsCount }} sharh</span>
            </p>
            <dl class="bars">
              @for (row of ratingRows(); track row.label) {
                <div class="bars__row">
                  <dt>{{ row.label }}</dt>
                  <dd>
                    <span class="bars__track" aria-hidden="true"><span [style.width.%]="row.value * 20"></span></span>
                    <span>{{ row.value.toFixed(1) }}</span>
                  </dd>
                </div>
              }
            </dl>
            }
          </section>
        </article>

        <aside class="book-card only-desktop" aria-label="Bron qilish">
          <p class="book-card__price"><span class="price-lg">{{ h.pricePerNight | sum }}</span><span class="muted"> / kecha</span></p>
          <p class="meta">Dam olish kunlari {{ h.weekendPrice | sum }} · kamida {{ h.minNights }} kecha</p>
          <div class="split book-card__dates">
            <label class="split__half split__half--labeled">
              <span class="websearch__label">Kelish</span>
              <input type="date" name="d-in" [min]="today" [ngModel]="store.criteria().checkIn" (ngModelChange)="setCheckIn($event)" />
            </label>
            <label class="split__half split__half--labeled">
              <span class="websearch__label">Ketish</span>
              <input type="date" name="d-out" [min]="minOut()" [ngModel]="store.criteria().checkOut" (ngModelChange)="setCheckOut($event)" />
            </label>
          </div>
          <div class="grid-2">
            <div class="field">
              <span class="field__label field__label--sm">Kattalar</span>
              <app-stepper label="Kattalar" [min]="1" [max]="30" [value]="store.criteria().adults" (valueChange)="store.patch({ adults: $event })" />
            </div>
            <div class="field">
              <span class="field__label field__label--sm">Bolalar</span>
              <app-stepper label="Bolalar" [min]="0" [max]="20" [value]="store.criteria().children" (valueChange)="store.patch({ children: $event })" />
            </div>
          </div>
          <dl class="book-card__rows">
            @if (quote().weekdayNights) {
              <div><dt>{{ quote().weekdayNights }} kecha × {{ h.pricePerNight | sum }}</dt><dd>{{ quote().weekdayNights * h.pricePerNight | sum }}</dd></div>
            }
            @if (quote().weekendNights) {
              <div><dt>{{ quote().weekendNights }} dam olish kechasi × {{ h.weekendPrice | sum }}</dt><dd>{{ quote().weekendNights * h.weekendPrice | sum }}</dd></div>
            }
            <div class="book-card__total"><dt>Jami</dt><dd>{{ quote().subtotal | sum }}</dd></div>
          </dl>
          @if (blocker()) {
            <p class="error" role="alert">{{ blocker() }}</p>
          }
          <button type="button" class="btn btn--primary btn--block" [disabled]="!!blocker()" (click)="bookOpen.set(true)">Bron qilish</button>
          <p class="meta book-card__note"><app-icon name="gift" [size]="16" /> Kelganingizdan keyin +{{ points() | num }} ball</p>
        </aside>
        </div>
        </div>

        <div class="bookbar only-mobile">
          <div>
            <p class="bookbar__total">{{ quote().subtotal | sum }}</p>
            <p class="meta" [class.error]="blocker()">{{ blocker() || guests() + ' mehmon · ' + quote().nights + ' kecha' }}</p>
          </div>
          <button type="button" class="btn btn--primary" [disabled]="!!blocker()" (click)="bookOpen.set(true)">Bron qilish</button>
        </div>
      </main>

      <app-booking-sheet [(open)]="bookOpen" [dacha]="h" />
    } @else if (store.dachas().length) {
      <main class="page">
        <div class="empty">
          <h1 class="h3">Dacha topilmadi</h1>
          <button type="button" class="btn btn--primary" (click)="back()">Orqaga qaytish</button>
        </div>
      </main>
    }
  `,
})
export class DachaDetail {
  readonly id = input.required<string>();
  protected store = inject(DachaStore);
  protected favorites = inject(FavoritesStore);
  private toast = inject(ToastStore);
  private location = inject(Location);
  private router = inject(Router);

  protected readonly amenityLabels = AMENITY_LABELS;
  protected readonly amenityIcons = AMENITY_ICONS;
  protected dacha = computed(() => this.store.dachas().find((h) => h.id === this.id()));
  protected guests = computed(() => guestsOf(this.store.criteria()));
  /** Refund steps for the chosen check-in day; steps already past are left out. */
  protected policy = computed(() => {
    const today = todayIso();
    return policyTimeline(this.store.criteria().checkIn).filter((s) => !s.until || s.until >= today);
  });
  protected quote = computed(() => {
    const d = this.dacha();
    const c = this.store.criteria();
    return d ? stayQuote(d, c.checkIn, c.checkOut) : { nights: 0, weekdayNights: 0, weekendNights: 0, subtotal: 0, tooShort: true };
  });
  /** Why the current selection cannot be booked, or ''. */
  protected blocker = computed(() => {
    const d = this.dacha();
    if (!d) return '';
    if (this.quote().nights < 1) return 'Sanalarni tanlang';
    if (this.quote().tooShort) return `Kamida ${d.minNights} kecha bron qilinadi`;
    if (this.guests() > d.maxGuests) return `Ko‘pi bilan ${d.maxGuests} mehmon sig‘adi`;
    if (!this.store.isFreeOnCriteria(d.id)) return 'Bu sanalarda band — boshqa sanani tanlang';
    return '';
  });
  protected points = computed(() => pointsForPayment(this.quote().subtotal));
  protected isFav = computed(() => this.favorites.ids().includes(this.id()));
  protected place = computed(() => {
    const d = this.dacha();
    if (!d) return '';
    const region = REGION_NAMES[d.region];
    return d.village === region ? region : `${d.village}, ${region}`;
  });
  protected point = computed(() => {
    const d = this.dacha();
    return d ? dachaPoint(d) : null;
  });
  protected fromTashkent = computed(() => REGIONS.find((r) => r.id === this.dacha()?.region)?.fromTashkentKm ?? 0);
  protected ratingRows = computed(() => {
    const r = this.dacha()?.ratings;
    if (!r) return [];
    return [
      { label: 'Muloqot', value: r.communication },
      { label: 'Tozalik', value: r.cleanliness },
      { label: 'Joylashuv', value: r.location },
      { label: 'Narx/sifat', value: r.value },
    ];
  });
  protected readonly today = todayIso();
  protected minOut = computed(() => addDays(this.store.criteria().checkIn, 1));
  protected expanded = signal(false);
  protected bookOpen = signal(false);

  setCheckIn(v: string) {
    if (!v) return;
    const out = this.store.criteria().checkOut > v ? this.store.criteria().checkOut : addDays(v, 1);
    this.store.patch({ checkIn: v, checkOut: out });
  }

  setCheckOut(v: string) {
    if (v && v > this.store.criteria().checkIn) this.store.patch({ checkOut: v });
  }

  back() {
    if (history.length > 1) this.location.back();
    else this.router.navigateByUrl('/home');
  }

  async share() {
    const d = this.dacha();
    if (!d) return;
    const url = location.href;
    try {
      if (navigator.share) await navigator.share({ title: d.name, url });
      else {
        await navigator.clipboard.writeText(url);
        this.toast.show('Havola nusxalandi');
      }
    } catch {
      /* user cancelled */
    }
  }
}

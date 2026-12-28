import { SiteFooter } from '../shared/site-footer';
import { GUEST_TYPES, HOUSE_RULES } from '../core/guest-types';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, resource, signal, viewChild } from '@angular/core';
import { Location, NgTemplateOutlet } from '@angular/common';
import { DachaCard } from '../shared/dacha-card';
import { GalleryView, PhotoGallery } from '../shared/photo-gallery';
import { DateField } from '../shared/date-field';
import { GuestField } from '../shared/guest-picker';
import { dealPct, nightPrice, upcomingDeal } from '../core/pricing';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AMENITY_GROUPS, AMENITY_LABELS, REGIONS, REGION_NAMES } from '../core/data/mock-data';
import { pct, priceBreakdown } from '../core/loyalty';
import { LoyaltyStore } from '../core/state/loyalty.store';
import { AuthStore } from '../core/state/auth.store';
import { SeoStore } from '../core/state/seo.store';
import { dachaSeo } from '../core/seo';
import { FavoritesStore } from '../core/state/favorites.store';
import { DachaStore, guestsOf, stayQuote } from '../core/state/dacha.store';
import { ToastStore } from '../core/state/toast.store';
import { addDays, formatLongDate, todayIso } from '../core/util/format';
import { AMENITY_ICONS, Icon } from '../shared/icon';
import { LongDatePipe, ShortDatePipe, SumPipe, PhotoPipe } from '../shared/pipes';
import { IconName } from '../shared/icon';
import { policyTimeline } from '../core/cancellation';
import { SiteHeader } from '../shared/site-header';
import { DachaMap } from '../shared/dacha-map';
import { dachaPoint } from '../core/geo';
import { BookingSheet } from './booking-sheet';

/** Sticky offset of the booking card: just under the site header. */
const STICKY_TOP = 96;

@Component({
  selector: 'app-dacha-detail',
  imports: [SiteFooter, PhotoPipe, PhotoGallery, DateField, GuestField, FormsModule, NgTemplateOutlet, RouterLink, DachaCard, Icon, SumPipe, LongDatePipe, ShortDatePipe, BookingSheet, SiteHeader, DachaMap],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-site-header />
    @if (dacha(); as h) {
      <main class="detail">
        <div class="hero only-mobile">
          <ul class="hero__track" aria-label="Rasmlar" (scroll)="onHeroScroll($event)">
            @for (p of h.photos; track $index; let i = $index) {
              <li class="hero__slide">
                <button type="button" class="hero__open" [attr.aria-label]="'Rasmni kattalashtirish, ' + (i + 1) + ' / ' + h.photos.length" (click)="openPhoto(i)">
                  <img [src]="p | photo: 900" [alt]="photoAlt(i)" class="hero__img" [attr.loading]="i ? 'lazy' : null" />
                </button>
              </li>
            }
          </ul>
          <button type="button" class="hero__count" [attr.aria-label]="'Barcha ' + h.photos.length + ' ta rasm'" (click)="galleryView.set('grid')">
            <app-icon name="grid" [size]="13" /> {{ slide() + 1 }} / {{ h.photos.length }}
          </button>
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
          <div class="detail-top__nav">
            <button type="button" class="back-link" (click)="back()">
              <app-icon name="chevron-left" [size]="18" /> Orqaga
            </button>
            <ng-container *ngTemplateOutlet="crumbs" />
          </div>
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

        <div class="gallery-wrap only-desktop">
          <ul class="gallery" [class.gallery--few]="h.photos.length < 5" aria-label="Rasmlar">
            @for (p of h.photos.slice(0, 5); track $index; let i = $index) {
              <li class="gallery__item">
                <button type="button" class="gallery__open" [attr.aria-label]="'Rasmni kattalashtirish: ' + photoAlt(i)" (click)="openPhoto(i)">
                  <img [src]="p | photo: i === 0 ? 1400 : 800" [alt]="photoAlt(i)" [attr.loading]="i ? 'lazy' : null" />
                </button>
              </li>
            }
          </ul>
          <button type="button" class="gallery__all" (click)="galleryView.set('grid')">
            <app-icon name="grid" [size]="16" /> Barcha rasmlar ({{ h.photos.length }})
          </button>
        </div>

        <div class="detail__grid">
        <article class="detail__sheet">
          <div class="detail__head only-mobile">
            <ng-container *ngTemplateOutlet="crumbs" />
            <h1 class="detail__title">{{ h.name }}</h1>
            <p class="detail__loc">
              <app-icon name="star" [size]="15" class="filled star" />
              <strong>{{ h.reviewsCount ? h.rating.toFixed(2) : 'Yangi' }}</strong>
              @if (h.reviewsCount) { <span class="muted">({{ h.reviewsCount }} sharh)</span> }
              <span class="muted">· {{ place() }} · {{ fromTashkent() }} km</span>
            </p>
            <p class="detail__price"><strong>{{ h.pricePerNight | sum }}</strong><span class="muted"> / kecha · dam olish kunlari {{ h.weekendPrice | sum }}</span></p>
          </div>

          <div class="host-row">
            <span class="avatar-sm host-row__avatar" aria-hidden="true">{{ h.host.name[0] }}</span>
            <div>
              <p class="host-row__name">Uy egasi: {{ h.host.name }}</p>
              <p class="meta">{{ h.host.since }}-yildan beri mezbon@if (h.host.verified) { · hujjatlari tekshirilgan }</p>
            </div>
          </div>

          @if (highlights().length) {
            <ul class="highlights" aria-label="Asosiy afzalliklar">
              @for (x of highlights(); track x.title) {
                <li class="highlight">
                  <span class="highlight__icon"><app-icon [name]="x.icon" [size]="20" /></span>
                  <span>
                    <span class="highlight__title">{{ x.title }}</span>
                    <span class="meta">{{ x.text }}</span>
                  </span>
                </li>
              }
            </ul>
          }

          <p class="points-strip only-mobile">
            <app-icon name="gift" [size]="18" />
            <span>Bu bron uchun <strong>+{{ points() | sum }} keshbek</strong> ({{ ratePct() }}) — dam olib bo‘lgach hamyoningizga tushadi</span>
          </p>

          <section class="section" aria-labelledby="details-h">
            <h2 class="section__title" id="details-h">Dacha haqida</h2>
            <ul class="specs">
              <li class="spec"><app-icon name="users" [size]="22" /><strong>{{ h.maxGuests }}</strong><span>mehmon</span></li>
              <li class="spec"><app-icon name="door-open" [size]="22" /><strong>{{ h.bedrooms }}</strong><span>yotoqxona</span></li>
              <li class="spec"><app-icon name="bed" [size]="22" /><strong>{{ h.beds }}</strong><span>karavot</span></li>
              <li class="spec"><app-icon name="bath" [size]="22" /><strong>{{ h.baths }}</strong><span>hammom</span></li>
              <li class="spec"><app-icon name="area" [size]="22" /><strong>{{ h.areaM2 }}</strong><span>m²</span></li>
            </ul>
            <p class="desc" [class.desc--clamped]="!expanded()" id="desc">{{ h.description }}</p>
            <button type="button" class="link-btn" aria-controls="desc" [attr.aria-expanded]="expanded()"
              (click)="expanded.set(!expanded())">{{ expanded() ? 'Yopish' : 'Batafsil' }}</button>
          </section>

          <section class="section" aria-labelledby="amen-h">
            <h2 class="section__title" id="amen-h">Qulayliklar</h2>
            @if (allAmenities()) {
              @for (g of amenityGroups(); track g.title) {
                <h3 class="amenity-group">{{ g.title }}</h3>
                <ul class="amenities">
                  @for (a of g.ids; track a) {
                    <li class="amenity"><app-icon [name]="amenityIcons[a]" [size]="20" /> {{ amenityLabels[a] }}</li>
                  }
                </ul>
              }
            } @else {
              <ul class="amenities">
                @for (a of h.amenities.slice(0, 10); track a) {
                  <li class="amenity"><app-icon [name]="amenityIcons[a]" [size]="20" /> {{ amenityLabels[a] }}</li>
                }
              </ul>
            }
            @if (h.amenities.length > 10 && !allAmenities()) {
              <button type="button" class="btn btn--outline amenity-more" (click)="allAmenities.set(true)">Barcha {{ h.amenities.length }} ta qulaylik</button>
            }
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
            @if (h.guestTypes?.length) {
              <div class="dd-gt">
                <p class="dd-gt__label">Kimlar uchun</p>
                <ul class="dd-gt__list">
                  @for (t of guestTypes; track t.id) {
                    <li [class.is-no]="!h.guestTypes!.includes(t.id)" [attr.aria-label]="t.label + (h.guestTypes!.includes(t.id) ? ': mumkin' : ': mumkin emas')">
                      <app-icon [name]="h.guestTypes!.includes(t.id) ? 'check' : 'x'" [size]="14" /> {{ t.label }}</li>
                  }
                </ul>
              </div>
            }
            <ul class="rules">
              <li><app-icon name="clock" [size]="18" /> Kelish {{ h.checkInTime }} dan, ketish {{ h.checkOutTime }} gacha</li>
              @if (h.houseRules; as hr) {
                @for (r of houseRules; track r.id) {
                  <li class="rules__yn" [class.is-no]="r.id !== 'marriageCert' && !hr[r.id]"><app-icon [name]="r.id === 'marriageCert' ? 'key' : hr[r.id] ? 'check' : 'x'" [size]="18" /> <span>{{ r.label }}: <b>{{ hr[r.id] ? r.yes : r.no }}</b></span></li>
                }
              }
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
            <div class="rating-box">
            <div class="rating-box__score">
              <strong>{{ h.rating.toFixed(2) }}</strong>
              <span class="rating-box__stars" aria-hidden="true">
                @for (s of [1, 2, 3, 4, 5]; track s) {
                  <app-icon name="star" [size]="16" class="filled" [class.star]="s <= round(h.rating)" />
                }
              </span>
              <span class="meta">{{ h.reviewsCount }} ta sharh</span>
            </div>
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
            </div>
            }
            @if (reviews.value()?.length) {
              <ul class="reviews" aria-label="Mehmonlar sharhlari">
                @for (r of shownReviews(); track r.id) {
                  <li class="review">
                    <div class="review__head">
                      <span class="review__avatar" aria-hidden="true">{{ r.author[0] }}</span>
                      <span>
                        <span class="review__name"><strong>{{ r.author }}</strong>
                          <span class="review__score"><app-icon name="star" [size]="13" class="filled star" /> {{ r.rating.toFixed(1) }}</span></span>
                        <span class="meta review__when">{{ stayMonth(r.stayedAt) }}da dam olgan</span>
                      </span>
                    </div>
                    @if (r.text) { <p class="review__text">{{ r.text }}</p> }
                  </li>
                }
              </ul>
              @if (reviews.value()!.length > 4 && !allReviews()) {
                <button type="button" class="btn btn--outline" (click)="allReviews.set(true)">Barcha {{ reviews.value()!.length }} ta sharhni ko‘rish</button>
              }
            }
            <p class="meta note">Sharhni faqat shu dachada bron qilib, dam olib chiqqan mehmon yoza oladi.</p>
          </section>
        </article>

        <aside #bookCard class="book-card only-desktop" aria-label="Bron qilish">
          <div class="book-card__head">
            <p class="book-card__price"><span class="price-lg">{{ h.pricePerNight | sum }}</span><span class="muted"> / kecha</span></p>
            @if (h.reviewsCount) {
              <span class="book-card__rating"><app-icon name="star" [size]="14" class="filled star" /> {{ h.rating.toFixed(2) }}</span>
            }
          </div>
          <p class="meta">Dam olish kunlari {{ h.weekendPrice | sum }} · kamida {{ h.minNights }} kecha</p>
          @if (deal(); as dl) {
            <p class="deal-note"><app-icon name="percent" [size]="15" /> Chegirmali kunlar bor: {{ dl.day | longDate }} — −{{ dl.pct }}%{{ dl.count > 1 ? ' va yana ' + (dl.count - 1) + ' kun' : '' }}</p>
          }
          <app-date-field class="book-card__dates" align="end" [checkIn]="store.criteria().checkIn" [checkOut]="store.criteria().checkOut"
            [busy]="store.busy()[h.id]" [priceOf]="priceOf()" [dealOf]="dealOf()" [minNights]="h.minNights" (rangeChange)="store.patch($event)" />
          <app-guest-field align="end" [adults]="store.criteria().adults" [children]="store.criteria().children" [max]="h.maxGuests"
            (guestsChange)="store.patch($event)" />
          <dl class="book-card__rows">
            @if (quote().weekdayNights) {
              <div><dt [title]="quote().weekdayNights + ' × ' + (h.pricePerNight | sum)">Ish kunlari, {{ quote().weekdayNights }} kecha</dt><dd>{{ quote().weekdayNights * h.pricePerNight | sum }}</dd></div>
            }
            @if (quote().weekendNights) {
              <div><dt [title]="quote().weekendNights + ' × ' + (h.weekendPrice | sum)">Dam olish kunlari, {{ quote().weekendNights }} kecha</dt><dd>{{ quote().weekendNights * h.weekendPrice | sum }}</dd></div>
            }
            @if (quote().specialNights) {
              <div><dt>Bayram narxi, {{ quote().specialNights }} kecha</dt><dd>{{ quote().specialTotal | sum }}</dd></div>
            }
            @if (quote().discount) {
              <div class="is-deal"><dt>Chegirma ({{ quote().dealNights }} kecha)</dt><dd>−{{ quote().discount | sum }}</dd></div>
            }
            <div class="book-card__total"><dt>Jami</dt><dd>{{ quote().subtotal | sum }}</dd></div>
          </dl>
          @if (blocker()) {
            <p class="error" role="alert">{{ blocker() }}</p>
          }
          <button type="button" class="btn btn--primary btn--block" [disabled]="!!blocker()" (click)="book()">Bron qilish</button>
          <p class="meta book-card__note">Hozir pul yechilmaydi — keyingi qadamda to‘lov sahifasi ochiladi</p>
          @if (freeUntil(); as f) {
            <p class="book-card__perk"><app-icon name="calendar" [size]="16" /> {{ f | longDate }} gacha bepul bekor qilish</p>
          }
          <p class="book-card__perk"><app-icon name="wallet" [size]="16" /> Dam olib bo‘lgach +{{ points() | sum }} keshbek ({{ ratePct() }})</p>
        </aside>
        </div>

        @if (similar().list.length) {
          <section class="similar" aria-labelledby="similar-h">
            <div class="similar__head">
              <h2 class="section__title" id="similar-h">{{ similar().title }}</h2>
              <a class="link-btn" [routerLink]="['/results']" [queryParams]="similar().sameRegion ? { region: h.region } : {}">
                {{ similar().sameRegion ? regionName() + 'dagi barcha dachalar' : 'Barcha dachalar' }} →</a>
            </div>
            <ul class="similar__list">
              @for (d of similar().list; track d.id) {
                <li><app-dacha-card [dacha]="d" /></li>
              }
            </ul>
          </section>
        }
        </div>

        <div class="bookbar only-mobile">
          <div>
            <p class="bookbar__total">{{ quote().subtotal | sum }}</p>
            <p class="meta" [class.error]="blocker()">{{ blocker() || (store.criteria().checkIn | shortDate) + ' – ' + (store.criteria().checkOut | shortDate) + ' · ' + guests() + ' mehmon' }}</p>
          </div>
          <button type="button" class="btn btn--primary" [disabled]="!!blocker()" (click)="book()">Bron qilish</button>
        </div>
      </main>
      <app-site-footer />

      <app-booking-sheet [(open)]="bookOpen" [dacha]="h" />
      <app-photo-gallery [photos]="h.photos" [title]="h.name" [(view)]="galleryView" [(index)]="galleryIndex" />
      <ng-template #crumbs>
        <nav class="crumbs" aria-label="Sahifa yo‘li">
          <ol>
            <li><a routerLink="/home">Dachalar</a></li>
            <li><a [routerLink]="['/results']" [queryParams]="{ region: h.region }">{{ regionName() }}</a></li>
            <li aria-current="page">{{ h.name }}</li>
          </ol>
        </nav>
      </ng-template>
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
  protected readonly guestTypes = GUEST_TYPES;
  protected readonly houseRules = HOUSE_RULES;
  private bookCard = viewChild<ElementRef<HTMLElement>>('bookCard');

  /**
   * The booking card sticks under the header; on a window too short for it,
   * it sticks by its bottom instead, so the "Bron qilish" button never
   * leaves the screen and the card is never cut in the middle.
   */
  private stickBookCard = effect((onCleanup) => {
    const el = this.bookCard()?.nativeElement;
    if (!el) return;
    const place = () => (el.style.top = Math.min(STICKY_TOP, window.innerHeight - el.offsetHeight - 16) + 'px');
    const ro = new ResizeObserver(place);
    ro.observe(el);
    window.addEventListener('resize', place);
    onCleanup(() => {
      ro.disconnect();
      window.removeEventListener('resize', place);
    });
  });

  readonly id = input.required<string>();
  protected store = inject(DachaStore);
  protected favorites = inject(FavoritesStore);
  private toast = inject(ToastStore);
  private location = inject(Location);
  private router = inject(Router);
  private auth = inject(AuthStore);
  private seo = inject(SeoStore);
  protected regionName = computed(() => (this.dacha() ? REGION_NAMES[this.dacha()!.region] : ''));
  /** "Nature" description of each photo for image search and screen readers. */
  photoAlt(i: number) {
    const d = this.dacha();
    if (!d) return '';
    return i === 0 ? `${d.name}, ${this.place()}` : `${d.name} — ${i + 1}-rasm`;
  }
  /** Up to 4 other dachas: same region first, then the closest by price. */
  protected similar = computed(() => {
    const d = this.dacha();
    if (!d) return { list: [], title: '', sameRegion: false };
    const others = this.store.dachas().filter((x) => x.id !== d.id);
    const near = others.filter((x) => x.region === d.region);
    const byPrice = (a: { pricePerNight: number }, b: { pricePerNight: number }) =>
      Math.abs(a.pricePerNight - d.pricePerNight) - Math.abs(b.pricePerNight - d.pricePerNight);
    const rest = others.filter((x) => x.region !== d.region).sort(byPrice);
    const list = [...near.sort(byPrice), ...rest].slice(0, 4);
    const sameRegion = near.length > 0;
    const onlyHere = list.every((x) => x.region === d.region);
    return { list, sameRegion, title: onlyHere ? `${REGION_NAMES[d.region]}dagi boshqa dachalar` : 'O‘xshash dachalar' };
  });
  private seoEffect = effect(() => {
    const d = this.dacha();
    if (d) this.seo.set(dachaSeo(d, this.seo.origin));
  });

  protected readonly amenityLabels = AMENITY_LABELS;
  protected allAmenities = signal(false);
  /** The listing's amenities, grouped; empty groups left out. */
  protected amenityGroups = computed(() => {
    const has = new Set(this.dacha()?.amenities ?? []);
    return AMENITY_GROUPS.map((g) => ({ title: g.title, ids: g.ids.filter((a) => has.has(a)) })).filter((g) => g.ids.length);
  });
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
    return d ? stayQuote(d, c.checkIn, c.checkOut) : { nights: 0, weekdayNights: 0, weekendNights: 0, subtotal: 0, discount: 0, dealNights: 0, specialNights: 0, specialTotal: 0, tooShort: true };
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
  private loyalty = inject(LoyaltyStore);
  /** Same figure as the booking sheet: cashback on what is paid after the wallet takes its part. */
  protected points = computed(
    () => priceBreakdown(this.quote().subtotal, this.loyalty.balance(), true, this.loyalty.account().stays).pointsEarned,
  );
  protected ratePct = computed(() => pct(this.loyalty.rate()));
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
  /** Written reviews; seeded listings may have a score without texts yet. */
  protected reviews = resource({
    params: () => ({ id: this.id(), count: this.dacha()?.reviewsCount ?? 0 }),
    loader: ({ params }) => this.store.reviews(params.id),
  });
  protected allReviews = signal(false);
  protected shownReviews = computed(() => (this.allReviews() ? this.reviews.value() ?? [] : (this.reviews.value() ?? []).slice(0, 4)));
  stayMonth(iso: string) {
    const months = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
    const [y, m] = iso.split('-').map(Number);
    return `${y}-yil ${months[m - 1]}`;
  }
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
  /** Last day a guest gets everything back, if that day is still ahead. */
  protected freeUntil = computed(() => this.policy().find((s) => s.refundShare === 1 && s.until)?.until ?? null);
  /** Up to three short reasons to book, from what we actually know about the listing. */
  protected highlights = computed(() => {
    const d = this.dacha();
    if (!d) return [];
    const out: { icon: IconName; title: string; text: string }[] = [];
    if (d.verified) out.push({ icon: 'shield-check', title: 'Jamoa tekshirgan', text: 'Rasmlar va qulayliklar joyida tasdiqlangan' });
    if (d.reviewsCount >= 20 && d.rating >= 4.8)
      out.push({ icon: 'star', title: 'Mehmonlar sevimlisi', text: `Reyting ${d.rating.toFixed(2)}, ${d.reviewsCount} ta sharh` });
    const free = this.freeUntil();
    if (free) out.push({ icon: 'calendar', title: 'Bepul bekor qilish', text: `${formatLongDate(free)} gacha pul to‘liq qaytadi` });
    if (d.host.responseMins <= 15) out.push({ icon: 'clock', title: 'Tez javob beradi', text: `Uy egasi odatda ${d.host.responseMins} daqiqada javob beradi` });
    if (d.amenities.includes('pool')) out.push({ icon: 'waves', title: 'Basseyn bor', text: 'Hovlida o‘z basseyni' });
    return out.slice(0, 3);
  });
  protected slide = signal(0);
  protected galleryView = signal<GalleryView>('closed');
  protected galleryIndex = signal(0);
  openPhoto(i: number) {
    this.galleryIndex.set(i);
    this.galleryView.set('viewer');
  }
  onHeroScroll(e: Event) {
    const el = e.target as HTMLElement;
    this.slide.set(Math.round(el.scrollLeft / el.clientWidth));
  }
  protected round = Math.round;
  protected readonly today = todayIso();
  protected expanded = signal(false);
  protected bookOpen = signal(false);
  /** Nightly price per date for the calendar. */
  protected priceOf = computed(() => {
    const d = this.dacha();
    return d ? (iso: string) => nightPrice(d, iso) : null;
  });
  protected dealOf = computed(() => {
    const d = this.dacha();
    return d?.deals ? (iso: string) => dealPct(d, iso) : null;
  });
  /** Nearest discounted free night, for the banner over the dates. */
  protected deal = computed(() => {
    const d = this.dacha();
    return d ? upcomingDeal(d, this.store.busy()[d.id]) : null;
  });

  book() {
    if (this.auth.isSignedIn()) this.bookOpen.set(true);
    else this.router.navigate(['/login'], { queryParams: { redirect: this.router.url } });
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

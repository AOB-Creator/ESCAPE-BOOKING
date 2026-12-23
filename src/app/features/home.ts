import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AMENITY_LABELS, DACHA_TYPES, PHOTOS, REGIONS } from '../core/data/mock-data';
import { AmenityId, Dacha, DachaType, Region, RegionId } from '../core/models';
import { DachaMap } from '../shared/dacha-map';
import { AuthStore } from '../core/state/auth.store';
import { BookingStore } from '../core/state/booking.store';
import { DachaStore } from '../core/state/dacha.store';
import { LoyaltyStore } from '../core/state/loyalty.store';
import { AMENITY_ICONS, Icon } from '../shared/icon';
import { DachaCard } from '../shared/dacha-card';
import { NumPipe, RangePipe } from '../shared/pipes';
import { NotificationsSheet } from './notifications-sheet';
import { SearchSheet } from './search-sheet';
import { WebSearch } from './web-search';

type Sort = 'location' | 'price' | 'rating' | 'reviews';

@Component({
  selector: 'app-home',
  imports: [RouterLink, Icon, DachaCard, DachaMap, NumPipe, RangePipe, SearchSheet, NotificationsSheet, WebSearch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page page--tabs home">
      <section class="home-hero" aria-labelledby="hero-h">
        <img class="home-hero__img only-desktop" [src]="heroPhoto" alt="" />
        <div class="home-hero__inner">
          <header class="greeting home__greet">
            <div>
              <p class="home-hero__hello">Salom{{ auth.firstName() ? ', ' + auth.firstName() : '' }}</p>
              <h1 class="h1 home-hero__title" id="hero-h">Shahar shovqinidan uzoqda dam oling</h1>
              <p class="home-hero__sub">Toshkentdan 50–250 km · {{ dachas.dachas().length }} ta dacha · Xavfsiz onlayn to‘lov</p>
            </div>
            <button type="button" class="icon-btn icon-btn--lg only-mobile" (click)="notifOpen.set(true)"
              [attr.aria-label]="'Bildirishnomalar' + (badge() ? ': ' + badge() + ' ta yangi' : '')">
              <app-icon name="bell" [size]="22" />
              @if (badge()) {
                <span class="badge" aria-hidden="true">{{ badge() }}</span>
              }
            </button>
          </header>

          <div class="home__search">
            <!-- Phone: one pill that opens the search sheet -->
            <div class="searchbar only-mobile">
              <button type="button" class="searchbar__main" (click)="searchOpen.set(true)">
                <app-icon name="search" />
                <span class="searchbar__text" [class.muted-2]="!c().query">{{ c().query || 'Chimyon, Chorvoq, Zomin…' }}</span>
              </button>
              <button type="button" class="icon-btn icon-btn--plain" aria-label="Filtrlar" (click)="searchOpen.set(true)">
                <app-icon name="sliders" />
              </button>
            </div>

            <!-- Desktop: inline segmented search -->
            <app-web-search class="only-desktop" />
          </div>
        </div>
      </section>

      <div class="home-cards">
        @if (!auth.isSignedIn()) {
          <a class="loyalty-card" routerLink="/login" [queryParams]="{ redirect: '/home' }">
            <div class="loyalty-card__top">
              <span class="loyalty-card__label"><app-icon name="gift" [size]="18" /> Escape bonus</span>
              <span class="pill pill--light">Kirish</span>
            </div>
            <p class="loyalty-card__points"><strong>+100</strong> ball</p>
            <p class="loyalty-card__meta">Telefon raqamingiz bilan kiring — 100 ball sovg‘a. Har 20 000 so‘m uchun yana 1 ball.</p>
          </a>
        } @else {
        <a class="loyalty-card" routerLink="/bonuses" [attr.aria-label]="'Bonuslar: ' + loyalty.balance() + ' ball'">
          <div class="loyalty-card__top">
            <span class="loyalty-card__label"><app-icon name="gift" [size]="18" /> Escape bonus</span>
            <span class="pill pill--light">{{ loyalty.progress().tier.name }}</span>
          </div>
          <p class="loyalty-card__points"><strong>{{ loyalty.balance() | num }}</strong> ball</p>
          <div class="progress progress--dark" aria-hidden="true">
            <span class="progress__bar" [style.width.%]="loyalty.progress().ratio * 100"></span>
          </div>
          <p class="loyalty-card__meta">
            @if (loyalty.progress().next; as next) {
              {{ next.name }} darajasigacha {{ loyalty.progress().remaining | num }} ball
            } @else {
              Eng yuqori daraja
            }
            @if (loyalty.account().pending) {
              · {{ loyalty.account().pending | num }} kutilmoqda
            }
          </p>
        </a>
        }

        <div class="map-promo">
          <app-dacha-map class="map-promo__map" mode="pins" [dachas]="dachas.dachas()" [still]="true" label="Dachalar xaritasi" />
          <button type="button" class="map-promo__overlay" (click)="openMap()">
            <span class="map-promo__text">
              <strong>Xaritada qidirish</strong>
              <span>Yo‘l, tog‘ va suvga yaqinligini ko‘ring</span>
            </span>
            <span class="map-promo__btn"><app-icon name="map" [size]="18" /> Xaritani ochish</span>
          </button>
        </div>
      </div>

      <section class="section home__quick" aria-labelledby="quick-h">
        <h2 class="section__title" id="quick-h">Nima kerak?</h2>
        <ul class="quick-chips">
          @for (q of quick; track q.id) {
            <li>
              <button type="button" class="quick-chip" (click)="openAmenity(q.id)">
                <app-icon [name]="amenityIcons[q.id]" [size]="18" />
                <span>{{ amenityLabels[q.id] }}</span>
                <span class="meta">{{ amenityCount(q.id) }}</span>
              </button>
            </li>
          }
        </ul>
      </section>

      <section class="section home__recent" aria-labelledby="recent-h">
        <div class="section__head">
          <h2 class="section__title" id="recent-h">Hududlar</h2>
          <p class="meta">{{ c().checkIn | range: c().checkOut }}</p>
        </div>
        <ul class="h-scroll h-scroll--grid-5">
          @for (city of cities; track city.id) {
            <li>
              <button type="button" class="city-card" (click)="openCity(city)">
                <img [src]="city.photo" alt="" loading="lazy" />
                <span class="photo-tag">{{ city.fromTashkentKm }} km</span>
                <span class="city-card__text">
                  <span class="city-card__name">{{ city.name }}</span>
                  <span class="city-card__dates">{{ countIn(city.id) }} ta dacha</span>
                </span>
              </button>
            </li>
          }
        </ul>
      </section>

      <section class="section home__popular" aria-labelledby="popular-h">
        <div class="section__head section__head--tools">
          <div>
            <h2 class="section__title" id="popular-h">Mashhur dachalar</h2>
            <p class="meta section__sub">{{ c().checkIn | range: c().checkOut }} uchun bo‘sh joylar birinchi</p>
          </div>
          <div class="toolbar only-desktop">
            <div class="segmented" role="radiogroup" aria-label="Saralash">
              @for (s of sorts; track s.id) {
                <button type="button" role="radio" class="segmented__item" [class.is-active]="sort() === s.id"
                  [attr.aria-checked]="sort() === s.id" (click)="sort.set(s.id)">{{ s.label }}</button>
              }
            </div>
          </div>
        </div>

        <div class="chips-row home__chips" role="radiogroup" aria-label="Joy turi">
          @for (t of types; track t.id) {
            <button type="button" role="radio" class="chip chip--sm" [class.is-active]="type() === t.id"
              [attr.aria-checked]="type() === t.id" (click)="type.set(t.id)">{{ t.label }}</button>
          }
          <span class="chips-row__sep only-mobile" aria-hidden="true"></span>
          @for (s of sorts; track s.id) {
            <button type="button" class="chip chip--sm only-mobile" [class.is-active]="sort() === s.id"
              [attr.aria-pressed]="sort() === s.id" (click)="sort.set(s.id)">{{ s.label }}</button>
          }
        </div>

        @if (popular().length) {
          <ul class="h-scroll h-scroll--grid">
            @for (h of popular(); track h.id) {
              <li><app-dacha-card [dacha]="h" [taken]="!dachas.isFreeOnCriteria(h.id)" /></li>
            }
          </ul>
        } @else {
          <p class="muted">Bu turdagi dacha hozircha yo‘q</p>
        }
      </section>
    </main>

    <app-search-sheet [(open)]="searchOpen" />
    <app-notifications-sheet [(open)]="notifOpen" />
  `,
})
export class Home {
  protected auth = inject(AuthStore);
  protected dachas = inject(DachaStore);
  protected loyalty = inject(LoyaltyStore);
  private bookings = inject(BookingStore);
  private router = inject(Router);

  protected c = this.dachas.criteria;
  protected searchOpen = signal(false);
  protected notifOpen = signal(false);
  protected sort = signal<Sort>('location');
  protected readonly sorts: { id: Sort; label: string }[] = [
    { id: 'location', label: 'Yaqinlik' },
    { id: 'price', label: 'Narx' },
    { id: 'rating', label: 'Reyting' },
    { id: 'reviews', label: 'Sharhlar' },
  ];
  protected readonly cities = REGIONS;
  protected readonly heroPhoto = PHOTOS.hero;
  protected readonly types = DACHA_TYPES;
  /** Quick type filter for the popular list (desktop toolbar). */
  protected type = signal<DachaType | 'all'>('all');
  protected badge = computed(() => this.bookings.upcoming().length);

  protected popular = computed(() => {
    const type = this.type();
    const list = this.dachas.dachas().filter((h) => type === 'all' || h.type === type);
    const km = (d: Dacha) => REGIONS.find((r) => r.id === d.region)?.fromTashkentKm ?? 0;
    const free = (d: Dacha) => (this.dachas.isFreeOnCriteria(d.id) ? 0 : 1);
    const by: Record<Sort, (a: Dacha, b: Dacha) => number> = {
      location: (a, b) => km(a) - km(b),
      price: (a, b) => a.pricePerNight - b.pricePerNight,
      rating: (a, b) => b.rating - a.rating,
      reviews: (a, b) => b.reviewsCount - a.reviewsCount,
    };
    return list.sort((a, b) => free(a) - free(b) || by[this.sort()](a, b));
  });

  private counts = computed(() => {
    const out: Partial<Record<RegionId, number>> = {};
    for (const d of this.dachas.dachas()) out[d.region] = (out[d.region] ?? 0) + 1;
    return out;
  });
  countIn(id: RegionId) {
    return this.counts()[id] ?? 0;
  }

  openMap() {
    this.dachas.search({ ...this.c(), query: '' });
    this.router.navigate(['/results'], { queryParams: { view: 'map' } });
  }

  /** What guests most often look for; one tap shows matching dachas. */
  protected readonly quick: { id: AmenityId }[] = [
    { id: 'pool' },
    { id: 'heatedPool' },
    { id: 'mangal' },
    { id: 'sauna' },
    { id: 'river' },
    { id: 'mountainView' },
    { id: 'playground' },
    { id: 'karaoke' },
  ];
  protected readonly amenityLabels = AMENITY_LABELS;
  protected readonly amenityIcons = AMENITY_ICONS;
  amenityCount(id: AmenityId) {
    return this.dachas.dachas().filter((d) => d.amenities.includes(id)).length;
  }

  openAmenity(id: AmenityId) {
    this.dachas.search({ ...this.c(), query: '', amenities: [id] });
    this.router.navigateByUrl('/results');
  }

  openCity(city: Region) {
    this.dachas.search({ ...this.c(), query: city.name });
    this.router.navigateByUrl('/results');
  }
}

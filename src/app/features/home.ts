import { basePrice, nightPrice, upcomingDeal } from '../core/pricing';
import { parseIso } from '../core/util/format';

const MONTHS_UZ = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const WEEKDAYS_UZ = ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'];
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AMENITY_LABELS, DACHA_TYPES, PHOTOS, REGIONS } from '../core/data/mock-data';
import { WELCOME_BONUS, pct } from '../core/loyalty';
import { AmenityId, Dacha, DachaType, RegionId } from '../core/models';
import { DachaMap } from '../shared/dacha-map';
import { AuthStore } from '../core/state/auth.store';
import { BookingStore } from '../core/state/booking.store';
import { DachaStore } from '../core/state/dacha.store';
import { LoyaltyStore } from '../core/state/loyalty.store';
import { AMENITY_ICONS, Icon } from '../shared/icon';
import { DachaCard } from '../shared/dacha-card';
import { PhotoPipe, RangePipe, SumPipe } from '../shared/pipes';
import { NotificationsSheet } from './notifications-sheet';
import { SearchSheet } from './search-sheet';
import { WebSearch } from './web-search';

type Sort = 'location' | 'price' | 'rating' | 'reviews';

@Component({
  selector: 'app-home',
  imports: [RouterLink, Icon, DachaCard, DachaMap, RangePipe, SumPipe, PhotoPipe, SearchSheet, NotificationsSheet, WebSearch],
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
              <span class="loyalty-card__label"><app-icon name="wallet" [size]="18" /> Escape keshbek</span>
              <span class="pill pill--light">Kirish</span>
            </div>
            <p class="loyalty-card__points"><strong>{{ welcome | sum }}</strong> sovg‘a</p>
            <p class="loyalty-card__meta">Telefon raqamingiz bilan kiring. Har bronda 1% dan 5% gacha pul hamyoningizga qaytadi.</p>
          </a>
        } @else {
        <a class="loyalty-card" routerLink="/bonuses" [attr.aria-label]="'Keshbek hamyoni: ' + loyalty.balance() + ' so‘m'">
          <div class="loyalty-card__top">
            <span class="loyalty-card__label"><app-icon name="wallet" [size]="18" /> Keshbek hamyoni</span>
            <span class="pill pill--light">{{ loyalty.progress().tier.name }} · {{ pctOf(loyalty.rate()) }}</span>
          </div>
          <p class="loyalty-card__points"><strong>{{ loyalty.balance() | sum }}</strong></p>
          <div class="progress progress--dark" aria-hidden="true">
            <span class="progress__bar" [style.width.%]="loyalty.progress().ratio * 100"></span>
          </div>
          <p class="loyalty-card__meta">
            @if (loyalty.progress().next; as next) {
              Yana {{ loyalty.progress().remaining }} ta dam olish — {{ pctOf(next.rate) }} keshbek
            } @else {
              Eng yuqori daraja
            }
            @if (loyalty.account().pending) {
              · {{ loyalty.account().pending | sum }} kutilmoqda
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
              <a class="city-card" [routerLink]="['/results']" [queryParams]="{ region: city.id }" [attr.aria-label]="city.name + 'dagi dachalar'">
                <img [src]="city.photo" alt="" loading="lazy" />
                <span class="photo-tag">{{ city.fromTashkentKm }} km</span>
                <span class="city-card__text">
                  <span class="city-card__name">{{ city.name }}</span>
                  <span class="city-card__dates">{{ countIn(city.id) }} ta dacha</span>
                </span>
              </a>
            </li>
          }
        </ul>
      </section>

      @if (deals().length) {
        <section class="section home__deals" aria-labelledby="deals-h">
          <div class="dl-head">
            <span class="dl-head__badge" aria-hidden="true"><app-icon name="percent" [size]="20" /></span>
            <div class="dl-head__text">
              <h2 class="dl-head__title" id="deals-h">Chegirmali kunlar</h2>
              <p class="dl-head__sub">Uy egalari bo‘sh kunlariga narxni tushirgan · {{ deals().length }} ta dacha</p>
            </div>
            <div class="dl-head__tools">
              <div class="view-toggle" role="radiogroup" aria-label="Ko‘rinish">
                <button type="button" role="radio" class="view-toggle__btn" [class.is-on]="dealsView() === 'cards'" [attr.aria-checked]="dealsView() === 'cards'"
                  (click)="setDealsView('cards')" title="Kartalar"><app-icon name="grid" [size]="17" /><span>Karta</span></button>
                <button type="button" role="radio" class="view-toggle__btn" [class.is-on]="dealsView() === 'list'" [attr.aria-checked]="dealsView() === 'list'"
                  (click)="setDealsView('list')" title="Ro‘yxat"><app-icon name="list" [size]="17" /><span>Ro‘yxat</span></button>
              </div>
              <button type="button" class="dl-all" (click)="openDeals()">Barchasi <span class="dl-all__n">{{ deals().length }}</span><app-icon name="chevron-right" [size]="16" /></button>
            </div>
          </div>
          @if (dealsView() === 'cards') {
            <ul class="h-scroll h-scroll--grid dl-cards">
              @for (x of deals(); track x.d.id) {
                <li><app-dacha-card [dacha]="x.d" /></li>
              }
            </ul>
          } @else {
            <ul class="dl-list">
              @for (x of deals(); track x.d.id) {
                <li>
                  <a class="dl-row" [routerLink]="['/dacha', x.d.id]">
                    <span class="dl-row__media">
                      <img [src]="x.d.photos[0] | photo: 240" alt="" loading="lazy" />
                      <span class="dl-row__pct">−{{ x.deal.best }}%</span>
                    </span>
                    <span class="dl-row__main">
                      <span class="dl-row__name">{{ x.d.name }}</span>
                      <span class="dl-row__meta">{{ placeOf(x.d) }} · ★ {{ x.d.rating.toFixed(1) }} · {{ x.d.maxGuests }} kishi</span>
                      <span class="dl-row__when"><app-icon name="calendar" [size]="13" /> {{ x.day }}{{ x.deal.count > 1 ? ' va yana ' + (x.deal.count - 1) + ' kun' : '' }}</span>
                    </span>
                    <span class="dl-row__price">
                      <s>{{ x.was | sum }}</s>
                      <strong>{{ x.now | sum }}</strong>
                      <span>/ kecha</span>
                    </span>
                  </a>
                </li>
              }
            </ul>
          }
        </section>
      }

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
  protected readonly welcome = WELCOME_BONUS;
  protected readonly pctOf = pct;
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

  /** Dachas with a discounted free night ahead, the soonest first. */
  protected deals = computed(() => {
    const busy = this.dachas.busy();
    return this.dachas
      .dachas()
      .flatMap((d) => {
        const deal = upcomingDeal(d, busy[d.id]);
        if (!deal) return [];
        const p = parseIso(deal.day);
        return [{ d, deal, was: basePrice(d, deal.day), now: nightPrice(d, deal.day), day: `${p.getDate()}-${MONTHS_UZ[p.getMonth()]}, ${WEEKDAYS_UZ[p.getDay()]}` }];
      })
      .sort((a, b) => a.deal.day.localeCompare(b.deal.day) || b.deal.best - a.deal.best)
      .slice(0, 8);
  });
  protected dealsView = signal<'cards' | 'list'>(localStorage.getItem('escape.dealsView') === 'list' ? 'list' : 'cards');
  setDealsView(v: 'cards' | 'list') {
    this.dealsView.set(v);
    try { localStorage.setItem('escape.dealsView', v); } catch { /* storage off */ }
  }
  placeOf(d: Dacha) {
    const r = REGIONS.find((x) => x.id === d.region)?.name ?? '';
    return d.village === r ? r : `${d.village}, ${r}`;
  }

  openDeals() {
    this.dachas.search({ ...this.c(), query: '', dealsOnly: true });
    this.router.navigateByUrl('/results');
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

}

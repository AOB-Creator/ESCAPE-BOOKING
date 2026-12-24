import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { Location } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Dacha, RegionId, SearchCriteria, SortId } from '../core/models';
import { SeoStore } from '../core/state/seo.store';
import { regionJsonLd, regionMeta, regionPage } from '../core/region-guides';
import { RegionIntro, RegionMore } from './region-guide';
import { DachaStore, SORTS, defaultCriteria, guestsOf, stayQuote } from '../core/state/dacha.store';
import { AMENITY_LABELS, REGION_NAMES } from '../core/data/mock-data';
import { DachaCard } from '../shared/dacha-card';
import { DachaMap } from '../shared/dacha-map';
import { Icon } from '../shared/icon';
import { RangePipe, SumPipe, PhotoPipe } from '../shared/pipes';
import { SearchFilters } from './search-filters';
import { SearchSheet } from './search-sheet';

@Component({
  selector: 'app-results',
  imports: [PhotoPipe, FormsModule, RouterLink, RegionIntro, RegionMore, DachaCard, DachaMap, Icon, RangePipe, SumPipe, SearchFilters, SearchSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page page--tabs" [class.page--map]="isMap()">
      <header class="topbar">
        <button type="button" class="icon-btn" aria-label="Orqaga" (click)="location.back()">
          <app-icon name="chevron-left" [size]="22" />
        </button>
        <div class="topbar__title">
          @if (regionInfo()) {
            <p class="h3">{{ title() }}</p>
          } @else {
            <h1 class="h3">{{ title() }}</h1>
          }
          <p class="meta">{{ c().checkIn | range: c().checkOut }} · {{ guests() }} mehmon · {{ store.results().length }} ta bo‘sh dacha</p>
        </div>
        <div class="view-switch only-desktop" role="radiogroup" aria-label="Ko‘rinish">
          <button type="button" role="radio" class="view-switch__item" [class.is-active]="!isMap()" [attr.aria-checked]="!isMap()" (click)="setView('list')">
            <app-icon name="list" [size]="18" /> Ro‘yxat
          </button>
          <button type="button" role="radio" class="view-switch__item" [class.is-active]="isMap()" [attr.aria-checked]="isMap()" (click)="setView('map')">
            <app-icon name="map" [size]="18" /> Xarita
          </button>
        </div>
        <button type="button" class="icon-btn" [class.only-mobile]="!isMap()" aria-label="Filtrlarni o‘zgartirish" (click)="sheet.set(true)">
          <app-icon name="sliders" />
        </button>
      </header>

      <div class="results-layout" [class.is-map]="isMap()">
        @if (isMap()) {
          <div class="results-map">
            <app-dacha-map
              mode="pins"
              [dachas]="mapDachas()"
              [muted]="takenIds()"
              [(selected)]="selected"
              (selectedChange)="card.set($event)"
              label="Dachalar xaritasi: narx belgisini bosing"
            />
            @if (cardDacha(); as d) {
              <div class="map-card" role="dialog" [attr.aria-label]="d.name">
                <a class="map-card__link" [routerLink]="['/dacha', d.id]">
                  <span class="map-card__media">
                    <img [src]="d.photos[0] | photo: 480" alt="" class="map-card__img" />
                    @if (takenIds().includes(d.id)) {
                      <span class="photo-tag photo-tag--dark">Bu sanalarda band</span>
                    } @else if (d.verified) {
                      <span class="photo-tag"><app-icon name="shield-check" [size]="13" /> Tekshirilgan</span>
                    }
                  </span>
                  <span class="map-card__body">
                    <span class="map-card__name">{{ d.name }}</span>
                    <span class="map-card__line">
                      <app-icon name="star" [size]="14" class="filled star" />
                      <strong>{{ d.reviewsCount ? d.rating.toFixed(2) : 'Yangi' }}</strong>
                      @if (d.reviewsCount) { <span class="muted">({{ d.reviewsCount }} sharh)</span> }
                      <span class="muted">· {{ placeOf(d) }}</span>
                    </span>
                    <span class="meta">{{ d.maxGuests }} kishigacha · {{ d.bedrooms }} yotoqxona · {{ d.areaM2 }} m²</span>
                    <span class="map-card__tags only-desktop">
                      @for (a of d.amenities.slice(0, 3); track a) {
                        <span class="tag">{{ amenityLabels[a] }}</span>
                      }
                    </span>
                    <span class="map-card__price">
                      <span><strong>{{ d.pricePerNight | sum }}</strong><span class="muted"> / kecha</span></span>
                      @if (quoteOf(d); as q) {
                        <span class="meta only-desktop">{{ q.nights }} kecha: {{ q.subtotal | sum }}</span>
                      }
                    </span>
                  </span>
                </a>
                <button type="button" class="icon-btn map-card__close" aria-label="Yopish" (click)="closeCard()">
                  <app-icon name="x" [size]="16" />
                </button>
              </div>
            }
          </div>
        }
        <aside class="filters-panel only-desktop" aria-label="Filtrlar">
          <form (ngSubmit)="apply()">
            <app-search-filters [(criteria)]="draft" [compact]="true" prefix="side-" />
            <div class="filters-panel__actions">
              <button type="button" class="btn btn--outline" (click)="reset()">Tozalash</button>
              <button type="submit" class="btn btn--primary">Qo‘llash</button>
            </div>
          </form>
        </aside>

        <div class="results-main">
          @if (!isMap() && regionInfo(); as rp) {
            <app-region-intro [page]="rp" />
          }
          <div class="res-bar">
            <p class="res-bar__count"><strong>{{ store.results().length }} ta dacha</strong> bo‘sh
              @if (store.taken().length) { <span class="muted">· {{ store.taken().length }} tasi band</span> }
            </p>
            <div class="res-sort" (focusout)="onSortBlur($event)">
              <button type="button" class="res-sort__btn" [class.is-open]="sortOpen()" aria-haspopup="listbox"
                [attr.aria-expanded]="sortOpen()" (click)="sortOpen.set(!sortOpen())">
                <app-icon name="sliders" [size]="16" />
                <span class="res-sort__label"><span class="muted">Saralash:</span> {{ sortLabel() }}</span>
                <app-icon name="chevron-down" [size]="16" class="res-sort__chev" />
              </button>
              @if (sortOpen()) {
                <ul class="res-sort__menu" role="listbox" aria-label="Saralash">
                  @for (s of sorts; track s.id) {
                    <li>
                      <button type="button" role="option" class="res-sort__opt" [class.is-on]="store.sort() === s.id"
                        [attr.aria-selected]="store.sort() === s.id" (click)="pickSort(s.id)">
                        <app-icon [name]="s.icon" [size]="17" />
                        <span>{{ s.label }}</span>
                        @if (store.sort() === s.id) { <app-icon name="check" [size]="16" class="res-sort__check" /> }
                      </button>
                    </li>
                  }
                </ul>
              }
            </div>
          </div>
          @if (store.results().length) {
            <ul class="v-list v-list--grid">
              @for (h of store.results(); track h.id) {
                <li [id]="'r-' + h.id" [class.is-hl]="isMap() && selected() === h.id" (mouseenter)="hover(h.id)">
                  <app-dacha-card [dacha]="h" [wide]="true" [stay]="quoteOf(h)" />
                </li>
              }
            </ul>
          } @else {
            <div class="empty">
              <app-icon name="search" [size]="28" />
              <h2 class="h3">Bo‘sh dacha topilmadi</h2>
              <p class="muted">Boshqa sanani tanlang, narx oralig‘ini kengaytiring yoki qulayliklarni kamaytiring</p>
              <button type="button" class="btn btn--primary" (click)="reset()">Filtrlarni tozalash</button>
            </div>
          }
          @if (store.taken().length) {
            <section class="section" aria-labelledby="taken-h">
              <h2 class="section__title" id="taken-h">Bu sanalarda band ({{ store.taken().length }})</h2>
              <ul class="v-list v-list--grid">
                @for (h of store.taken(); track h.id) {
                  <li [id]="'r-' + h.id" [class.is-hl]="isMap() && selected() === h.id" (mouseenter)="hover(h.id)">
                    <app-dacha-card [dacha]="h" [taken]="true" [wide]="true" />
                  </li>
                }
              </ul>
            </section>
          }
          @if (!isMap() && regionInfo(); as rp) {
            <app-region-more [page]="rp" />
          }
        </div>
      </div>
    </main>
    <button type="button" class="map-toggle only-mobile" (click)="setView(isMap() ? 'list' : 'map')">
      <app-icon [name]="isMap() ? 'list' : 'map'" [size]="18" />
      {{ isMap() ? 'Ro‘yxat' : 'Xarita' }}
    </button>
    <app-search-sheet [(open)]="sheet" />
  `,
})
export class Results {
  protected store = inject(DachaStore);
  protected location = inject(Location);
  private router = inject(Router);
  /** ?view=map, bound from the URL so the map view can be linked and survives reload. */
  readonly view = input<string>();
  /** ?region=chimyon: a region page that search engines can index. */
  readonly region = input<string>();
  private seo = inject(SeoStore);
  /** Copy and figures for a region page; only while the search still is that region. */
  protected regionInfo = computed(() => {
    const id = this.region() as RegionId | undefined;
    if (!id || !REGION_NAMES[id] || this.c().query !== REGION_NAMES[id]) return null;
    return regionPage(id, this.store.dachas());
  });
  protected isMap = computed(() => this.view() === 'map');
  protected selected = signal<string | null>(null);
  protected mapDachas = computed(() => [...this.store.results(), ...this.store.taken()]);
  protected takenIds = computed(() => this.store.taken().map((d) => d.id));
  /** Dacha whose card is open over the map: set by clicking a pin, not by hovering the list. */
  protected card = signal<string | null>(null);
  protected cardDacha = computed(() => this.mapDachas().find((d) => d.id === this.card()) ?? null);
  protected readonly amenityLabels = AMENITY_LABELS;
  protected readonly sorts = SORTS;
  protected sortOpen = signal(false);
  protected sortLabel = computed(() => SORTS.find((s) => s.id === this.store.sort())?.label ?? '');
  protected pickSort(id: SortId) {
    this.store.sort.set(id);
    this.sortOpen.set(false);
  }
  protected onSortBlur(e: FocusEvent) {
    if (!(e.currentTarget as HTMLElement).contains(e.relatedTarget as Node)) this.sortOpen.set(false);
  }
  protected placeOf(d: Dacha) {
    const region = REGION_NAMES[d.region];
    return d.village === region ? region : `${d.village}, ${region}`;
  }
  protected quoteOf(d: Dacha) {
    const c = this.c();
    const q = stayQuote(d, c.checkIn, c.checkOut);
    return q.nights > 0 ? q : null;
  }
  closeCard() {
    this.card.set(null);
    this.selected.set(null);
  }
  protected sheet = signal(false);
  protected c = this.store.criteria;
  protected guests = computed(() => guestsOf(this.c()));
  /** "Chorvoq", "Basseyn, Mangal", "Chorvoq · Basseyn" or "Barcha dachalar". */
  protected title = computed(() => {
    const c = this.c();
    const extras = c.amenities.map((a) => AMENITY_LABELS[a]).join(', ');
    return [c.dealsOnly ? 'Chegirmalar' : '', c.query, extras].filter(Boolean).join(' · ') || 'Barcha dachalar';
  });
  /** Sidebar draft; applied on submit. */
  protected draft = signal<SearchCriteria>(this.c());

  constructor() {
    effect(() => this.draft.set(this.c()));
    effect(() => {
      this.view(); // a view switch is a navigation too, which resets the tags
      const id = this.region() as RegionId | undefined;
      const name = id && REGION_NAMES[id];
      if (!name) return;
      const page = this.regionInfo();
      const all = this.store.dachas();
      untracked(() => {
        if (this.c().query !== name) this.store.patch({ query: name });
        if (page) this.seo.set({ ...regionMeta(page), url: `${this.seo.origin}/results?region=${id}`, jsonLd: regionJsonLd(page, all, this.seo.origin) });
      });
    });
    // A pin was clicked: bring its card into view in the side list (desktop).
    effect(() => {
      const id = this.selected();
      if (!id || !this.isMap() || !matchMedia('(min-width: 960px)').matches || this.hovering) return;
      document.getElementById('r-' + id)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  private hovering = false;
  protected hover(id: string) {
    if (!this.isMap()) return;
    this.hovering = true;
    this.selected.set(id);
    queueMicrotask(() => (this.hovering = false));
  }

  setView(v: 'list' | 'map') {
    this.closeCard();
    this.router.navigate([], { queryParams: { view: v === 'map' ? 'map' : null }, queryParamsHandling: 'merge', replaceUrl: true });
  }

  apply() {
    this.store.search(this.draft());
  }

  reset() {
    const d = defaultCriteria();
    this.store.search({ ...d, checkIn: this.c().checkIn, checkOut: this.c().checkOut });
  }
}

import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AMENITY_LABELS, REGION_NAMES } from '../core/data/mock-data';
import { Dacha } from '../core/models';
import { FavoritesStore } from '../core/state/favorites.store';
import { DachaStore } from '../core/state/dacha.store';
import { upcomingDeal } from '../core/pricing';
import { parseIso } from '../core/util/format';

const MONTHS_SHORT_UZ = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
import { Icon } from './icon';
import { SumPipe, PhotoPipe } from './pipes';

@Component({
  selector: 'app-dacha-card',
  imports: [PhotoPipe, RouterLink, Icon, SumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'dacha-card', '[class.dacha-card--wide]': 'wide()', '[class.is-taken]': 'taken()' },
  template: `
    <div class="dacha-card__media">
      <ul class="dacha-card__track" (scroll)="onScroll($event)" #track>
        @for (p of shots(); track $index; let i = $index) {
          <li class="dacha-card__slide">
            <a [routerLink]="['/dacha', dacha().id]" tabindex="-1" aria-hidden="true">
              <img [src]="p | photo: 720" alt="" [attr.loading]="'lazy'" class="dacha-card__img" draggable="false" />
            </a>
          </li>
        }
      </ul>
      @if (shots().length > 1) {
        <button type="button" class="dacha-card__nav dacha-card__nav--prev" aria-label="Oldingi rasm" [hidden]="slide() === 0" (click)="go(track, -1)">
          <app-icon name="chevron-left" [size]="16" />
        </button>
        <button type="button" class="dacha-card__nav dacha-card__nav--next" aria-label="Keyingi rasm" [hidden]="slide() === shots().length - 1" (click)="go(track, 1)">
          <app-icon name="chevron-right" [size]="16" />
        </button>
        <span class="dacha-card__dots" aria-hidden="true">
          @for (p of shots(); track $index; let i = $index) { <i [class.is-on]="i === slide()"></i> }
        </span>
      }
      @if (taken()) {
        <span class="photo-tag photo-tag--dark">Bu sanalarda band</span>
      } @else if (dacha().verified) {
        <span class="photo-tag"><app-icon name="shield-check" [size]="14" /> Tekshirilgan</span>
      }
      @if (deal(); as dl) {
        <span class="deal-tag" [attr.aria-label]="dl.pct + ' foiz chegirma, ' + dealDay()">
          <strong>−{{ dl.best }}%</strong><span>{{ dealDay() }}</span>
        </span>
      }
      <button
        type="button"
        class="icon-btn fav-btn"
        [class.is-active]="isFav()"
        [attr.aria-pressed]="isFav()"
        [attr.aria-label]="(isFav() ? 'Sevimlilardan olib tashlash: ' : 'Sevimlilarga qo‘shish: ') + dacha().name"
        (click)="favorites.toggle(dacha().id)"
      >
        <app-icon name="heart" [size]="20" [class.filled]="isFav()" />
      </button>
    </div>
    <a class="dacha-card__body stretched" [routerLink]="['/dacha', dacha().id]">
      <h3 class="dacha-card__name">{{ dacha().name }}</h3>
      <p class="rating-line">
        <app-icon name="star" [size]="16" class="filled star" />
        @if (dacha().reviewsCount) {
          <span>{{ dacha().rating.toFixed(2) }}</span>
          <span class="muted">({{ dacha().reviewsCount }} sharh)</span>
        } @else {
          <span>Yangi</span>
        }
      </p>
      <p class="meta">{{ place() }} · {{ dacha().maxGuests }} kishigacha · {{ dacha().bedrooms }} xona</p>
      <ul class="tag-list" aria-label="Qulayliklar">
        @for (a of dacha().amenities.slice(0, 3); track a) {
          <li class="tag">{{ labels[a] }}</li>
        }
      </ul>
      <p class="dacha-card__price">
        <span class="price">{{ dacha().pricePerNight | sum }}</span>
        <span class="muted"> / kecha</span>
        @if (stay(); as q) {
          <span class="dacha-card__total">{{ q.nights }} kecha:
            @if (q.discount) { <s>{{ q.subtotal + q.discount | sum }}</s> }
            <strong [class.is-deal]="q.discount">{{ q.subtotal | sum }}</strong></span>
        }
      </p>
    </a>
  `,
})
export class DachaCard {
  protected favorites = inject(FavoritesStore);
  readonly dacha = input.required<Dacha>();
  /** Already booked on the searched dates. */
  readonly taken = input(false);
  readonly wide = input(false);
  /** Price for the searched dates, shown under the nightly price. */
  readonly stay = input<{ nights: number; subtotal: number; discount: number } | null>(null);
  private dachaStore = inject(DachaStore);
  /** Nearest discounted free night ahead. */
  protected deal = computed(() => upcomingDeal(this.dacha(), this.dachaStore.busy()[this.dacha().id]));
  protected dealDay = computed(() => {
    const dl = this.deal();
    if (!dl) return '';
    const d = parseIso(dl.day);
    return dl.count > 1 && dl.best !== dl.pct ? `${d.getDate()}-${MONTHS_SHORT_UZ[d.getMonth()]} dan` : `${d.getDate()}-${MONTHS_SHORT_UZ[d.getMonth()]}`;
  });
  /** Up to five photos to flip through on the card. */
  protected shots = computed(() => this.dacha().photos.slice(0, 5));
  protected slide = signal(0);
  protected onScroll(e: Event) {
    const el = e.target as HTMLElement;
    this.slide.set(Math.round(el.scrollLeft / el.clientWidth));
  }
  protected go(track: HTMLElement, step: number) {
    track.scrollBy({ left: step * track.clientWidth, behavior: 'smooth' });
  }
  protected readonly labels = AMENITY_LABELS;
  protected isFav = computed(() => this.favorites.ids().includes(this.dacha().id));
  protected place = computed(() => {
    const d = this.dacha();
    const region = REGION_NAMES[d.region];
    return d.village === region ? region : `${d.village}, ${region}`;
  });
}

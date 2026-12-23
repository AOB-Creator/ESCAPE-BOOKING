import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AMENITY_LABELS, REGION_NAMES } from '../core/data/mock-data';
import { Dacha } from '../core/models';
import { FavoritesStore } from '../core/state/favorites.store';
import { Icon } from './icon';
import { SumPipe, PhotoPipe } from './pipes';

@Component({
  selector: 'app-dacha-card',
  imports: [PhotoPipe, RouterLink, Icon, SumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'dacha-card', '[class.dacha-card--wide]': 'wide()', '[class.is-taken]': 'taken()' },
  template: `
    <div class="dacha-card__media">
      <img [src]="dacha().photos[0] | photo: 720" alt="" loading="lazy" class="dacha-card__img" />
      @if (taken()) {
        <span class="photo-tag photo-tag--dark">Bu sanalarda band</span>
      } @else if (dacha().verified) {
        <span class="photo-tag"><app-icon name="shield-check" [size]="14" /> Tekshirilgan</span>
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
  protected readonly labels = AMENITY_LABELS;
  protected isFav = computed(() => this.favorites.ids().includes(this.dacha().id));
  protected place = computed(() => {
    const d = this.dacha();
    const region = REGION_NAMES[d.region];
    return d.village === region ? region : `${d.village}, ${region}`;
  });
}

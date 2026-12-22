import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FavoritesStore } from '../core/state/favorites.store';
import { DachaStore } from '../core/state/dacha.store';
import { DachaCard } from '../shared/dacha-card';
import { Icon } from '../shared/icon';

@Component({
  selector: 'app-favorites',
  imports: [RouterLink, DachaCard, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page page--tabs">
      <header class="page-head">
        <h1 class="h1">Sevimlilar</h1>
      </header>
      @if (list().length) {
        <ul class="v-list v-list--grid">
          @for (h of list(); track h.id) {
            <li><app-dacha-card [dacha]="h" [wide]="true" /></li>
          }
        </ul>
      } @else {
        <div class="empty">
          <app-icon name="heart" [size]="28" />
          <h2 class="h3">Sevimlilar bo‘sh</h2>
          <p class="muted">Yoqqan dachani yurakcha bilan belgilang</p>
          <a class="btn btn--primary" routerLink="/home">Dachalarni ko‘rish</a>
        </div>
      }
    </main>
  `,
})
export class Favorites {
  private favorites = inject(FavoritesStore);
  private dachas = inject(DachaStore);
  protected list = computed(() =>
    this.favorites
      .ids()
      .map((id) => this.dachas.dachas().find((h) => h.id === id))
      .filter((h) => !!h),
  );
}

import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { REGION_NAMES } from '../core/data/mock-data';
import { Booking } from '../core/models';
import { BookingStore } from '../core/state/booking.store';
import { DachaStore } from '../core/state/dacha.store';
import { Icon } from '../shared/icon';
import { NumPipe, RangePipe, SumPipe } from '../shared/pipes';

@Component({
  selector: 'app-bookings',
  imports: [RouterLink, Icon, NumPipe, RangePipe, SumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page page--tabs">
      <header class="page-head">
        <h1 class="h1">Bronlarim</h1>
      </header>

      @if (store.bookings().length) {
        <ul class="v-list v-list--grid">
          @for (b of store.bookings(); track b.id) {
            @let h = dacha(b);
            <li class="booking">
              <a class="booking__link" [routerLink]="['/dacha', b.dachaId]">
                <img class="booking__img" [src]="h?.photos?.[0]" alt="" loading="lazy" />
                <span class="booking__main">
                  <span class="booking__name">{{ h?.name }}</span>
                  <span class="meta">{{ place(b) }} · {{ b.checkIn | range: b.checkOut }} · {{ b.guests }} mehmon</span>
                  <span class="booking__total">{{ b.paid | sum }}</span>
                </span>
              </a>
              <div class="booking__foot">
                @if (b.status === 'pending') {
                  <span class="pill pill--soft">Kutilmoqda · +{{ b.pointsEarned | num }} ball</span>
                  <button type="button" class="link-btn meta" (click)="store.demoCheckIn(b)"
                    title="Prototip: uy egasi kelganingizni tasdiqlashini taqlid qiladi">Demo: yetib keldim</button>
                } @else if (b.status === 'completed') {
                  <span class="pill pill--dark">Yakunlandi</span>
                  <span class="meta">+{{ b.pointsEarned | num }} ball hisoblandi</span>
                } @else {
                  <span class="pill pill--soft">Bekor qilingan</span>
                }
              </div>
            </li>
          }
        </ul>
      } @else {
        <div class="empty">
          <app-icon name="luggage" [size]="28" />
          <h2 class="h3">Hali bron yo‘q</h2>
          <p class="muted">Dacha tanlang va birinchi broningiz uchun ball oling</p>
          <a class="btn btn--primary" routerLink="/home">Dacha tanlash</a>
        </div>
      }
    </main>
  `,
})
export class Bookings {
  protected store = inject(BookingStore);
  private dachas = inject(DachaStore);
  private map = computed(() => new Map(this.dachas.dachas().map((h) => [h.id, h])));

  dacha(b: Booking) {
    return this.map().get(b.dachaId);
  }

  place(b: Booking) {
    const d = this.dacha(b);
    return d ? `${d.village}, ${REGION_NAMES[d.region]}` : '';
  }
}

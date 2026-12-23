import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { REGION_NAMES } from '../../core/data/mock-data';
import { DEMO } from '../../core/config';
import { Dacha, HostBooking, ListingStatus } from '../../core/models';
import { AuthStore } from '../../core/state/auth.store';
import { COMMISSION, HostStore, hostPayout } from '../../core/state/host.store';
import { ToastStore } from '../../core/state/toast.store';
import { formatPhone } from '../../core/util/format';
import { BottomSheet } from '../../shared/bottom-sheet';
import { Icon } from '../../shared/icon';
import { RangePipe, SumPipe } from '../../shared/pipes';

const STATUS: Record<ListingStatus, string> = {
  review: 'Tekshiruvda',
  published: 'Faol',
  paused: 'To‘xtatilgan',
  rejected: 'Rad etilgan',
};

@Component({
  selector: 'app-host-dashboard',
  imports: [NgTemplateOutlet, RouterLink, Icon, SumPipe, RangePipe, BottomSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page page--tabs hostd">
      <header class="page-head hostd__head">
        <div>
          <h1 class="h1">Uy egasi kabineti</h1>
          <p class="muted">Salom, {{ auth.firstName() }}. Dachalaringiz, kalendar va bronlar shu yerda.</p>
        </div>
        @if (host.listings().length) {
          <a class="btn btn--primary" routerLink="/host/new"><app-icon name="plus" [size]="18" /> Dacha qo‘shish</a>
        }
      </header>

      @if (!host.loaded()) {
        <p class="muted">Yuklanmoqda…</p>
      } @else if (!host.listings().length) {
        <section class="host-hero">
          <span class="host-hero__icon"><app-icon name="home" [size]="28" /></span>
          <h2 class="h2">Dachangizni ijaraga bering</h2>
          <p class="muted">E’lon joylash bepul. Mehmonlar onlayn bron qiladi va oldindan to‘laydi.</p>
          <ul class="host-hero__list">
            <li><app-icon name="check" [size]="18" /> Faqat brondan {{ pct }}% xizmat haqi, oylik to‘lov yo‘q</li>
            <li><app-icon name="check" [size]="18" /> Pul mehmon kelganidan keyin kartangizga o‘tkaziladi</li>
            <li><app-icon name="check" [size]="18" /> Band kunlarni kalendarda o‘zingiz boshqarasiz</li>
            <li><app-icon name="check" [size]="18" /> Depozit va qoidalarni o‘zingiz belgilaysiz</li>
          </ul>
          <a class="btn btn--primary" routerLink="/host/new">Birinchi dachani qo‘shish</a>
        </section>
      } @else {
        <ul class="host-stats">
          <li class="host-stat"><span class="meta">Kutilayotgan daromad</span><strong>{{ host.expected() | sum }}</strong>
            <span class="meta">{{ host.upcoming().length }} ta bron</span></li>
          <li class="host-stat"><span class="meta">Ishlab topilgan</span><strong>{{ host.earned() | sum }}</strong>
            <span class="meta">xizmat haqi ({{ pct }}%) ayirilgan</span></li>
          <li class="host-stat"><span class="meta">Faol e’lonlar</span><strong>{{ host.active() }} / {{ host.listings().length }}</strong>
            <span class="meta">qidiruvda ko‘rinadi</span></li>
        </ul>

        <div class="host-grid">
          <section aria-labelledby="ls-h">
            <h2 class="section__title" id="ls-h">Dachalarim</h2>
            <ul class="host-list">
              @for (d of host.listings(); track d.id) {
                <li class="listing">
                  <img class="listing__img" [src]="d.photos[0]" alt="" />
                  <div class="listing__main">
                    <p class="listing__name">{{ d.name }}</p>
                    <p class="meta">{{ d.village }}, {{ regionName(d) }} · {{ d.pricePerNight | sum }} / kecha</p>
                    <span class="pill" [class.pill--dark]="d.status === 'published'" [class.pill--soft]="d.status !== 'published'">
                      {{ status[d.status ?? 'review'] }}
                    </span>
                    @if (d.status === 'review') {
                      <p class="meta listing__note">Jamoamiz 24 soat ichida qo‘ng‘iroq qilib, dachani ko‘rib chiqadi.</p>
                    }
                    @if (d.status === 'rejected') {
                      <p class="listing__reason"><app-icon name="info" [size]="16" />
                        <span><strong>Sabab:</strong> {{ d.rejectReason }}. Tuzatib saqlasangiz, e’lon qayta tekshiruvga yuboriladi.</span></p>
                    }
                  </div>
                  <div class="listing__actions">
                    <a class="chip chip--sm" [routerLink]="['/host', d.id, 'calendar']"><app-icon name="calendar" [size]="16" /> Kalendar</a>
                    <a class="chip chip--sm" [routerLink]="['/host', d.id, 'edit']"><app-icon name="edit" [size]="16" /> Tahrirlash</a>
                    @switch (d.status) {
                      @case ('review') {
                        @if (demo) {
                          <button type="button" class="chip chip--sm" title="Demo: jamoa tekshiruvini taqlid qiladi" (click)="setStatus(d, 'published')">Demo: tasdiqlash</button>
                        }
                      }
                      @case ('published') {
                        <a class="chip chip--sm" [routerLink]="['/dacha', d.id]">Ko‘rish</a>
                        <button type="button" class="chip chip--sm" (click)="setStatus(d, 'paused')">To‘xtatish</button>
                      }
                      @case ('paused') {
                        <button type="button" class="chip chip--sm" (click)="setStatus(d, 'published')">Faollashtirish</button>
                      }
                    }
                    <button type="button" class="chip chip--sm" (click)="toRemove.set(d)">O‘chirish</button>
                  </div>
                </li>
              }
            </ul>
          </section>

          <section aria-labelledby="bk-h">
            <h2 class="section__title" id="bk-h">Bronlar</h2>
            @if (host.bookings().length) {
              <ul class="host-list">
                @for (b of host.upcoming(); track b.booking.id) {
                  <ng-container *ngTemplateOutlet="row; context: { $implicit: b }" />
                }
                @for (b of host.past(); track b.booking.id) {
                  <ng-container *ngTemplateOutlet="row; context: { $implicit: b }" />
                }
              </ul>
            } @else {
              <p class="muted host-empty">Hozircha bron yo‘q. E’lon faol bo‘lgach, mehmonlar bron qilishi bilan shu yerda ko‘rinadi.</p>
            }
          </section>
        </div>
      }
    </main>

    <ng-template #row let-b>
      <li class="hb">
        <div class="hb__top">
          <span class="avatar-sm" aria-hidden="true">{{ b.guestName.charAt(0).toUpperCase() }}</span>
          <div class="hb__main">
            <p class="listing__name">{{ b.guestName }}</p>
            <p class="meta">{{ dachaName(b) }}</p>
          </div>
          <span class="pill" [class.pill--dark]="!b.arrived" [class.pill--soft]="b.arrived">{{ b.arrived ? 'Keldi' : 'Kutilmoqda' }}</span>
        </div>
        <p class="meta">{{ b.booking.checkIn | range: b.booking.checkOut }} · {{ b.booking.nights }} kecha · {{ b.booking.guests }} mehmon</p>
        <p class="hb__money">Sizga: <strong>{{ payout(b) | sum }}</strong> <span class="meta">&nbsp;· mehmon to‘lovi {{ b.booking.subtotal | sum }}</span></p>
        <div class="hb__actions">
          @if (b.guestPhone) {
            <a class="chip chip--sm" [href]="'tel:' + b.guestPhone"><app-icon name="phone" [size]="16" /> {{ phone(b.guestPhone) }}</a>
          }
          @if (!b.arrived) {
            <button type="button" class="chip chip--sm" (click)="arrive(b)"><app-icon name="check" [size]="16" /> Mehmon keldi</button>
            <button type="button" class="chip chip--sm" (click)="askCancel(b)">Bekor qilish</button>
          }
        </div>
      </li>
    </ng-template>

    <app-bottom-sheet [open]="!!toCancel()" (openChange)="!$event && toCancel.set(null)" title="Bronni bekor qilish">
      @if (toCancel(); as b) {
        <div class="stack">
          <p>{{ b.guestName }} · {{ b.booking.checkIn | range: b.booking.checkOut }}</p>
          <p class="hd-warn">Mehmonga {{ b.booking.paid | sum }} to‘liq qaytariladi, sizga hech narsa o‘tkazilmaydi.
            Asossiz bekor qilishlar e’loningizni to‘xtatishga sabab bo‘lishi mumkin.</p>
          <label class="field">
            <span class="field__label">Sabab (mehmon ko‘radi)</span>
            <textarea class="input hd-area" rows="3" maxlength="300" placeholder="Masalan, uyda ta’mir ishlari boshlandi"
              [value]="cancelReason()" (input)="cancelReason.set($any($event.target).value)"></textarea>
          </label>
        </div>
      }
      <div sheet-footer class="sheet__footer">
        <button type="button" class="btn btn--outline" (click)="toCancel.set(null)">Ortga</button>
        <button type="button" class="btn btn--primary" [disabled]="cancelReason().trim().length < 5" (click)="confirmCancel()">Bronni bekor qilish</button>
      </div>
    </app-bottom-sheet>

    <app-bottom-sheet [open]="!!toRemove()" (openChange)="!$event && toRemove.set(null)" title="E’lonni o‘chirish">
      <p>“{{ toRemove()?.name }}” e’loni va uning kalendari o‘chiriladi. Mavjud bronlar saqlanib qoladi.</p>
      <div sheet-footer class="sheet__footer">
        <button type="button" class="btn btn--outline" (click)="toRemove.set(null)">Bekor qilish</button>
        <button type="button" class="btn btn--primary" (click)="remove()">O‘chirish</button>
      </div>
    </app-bottom-sheet>
  `,
  styles: `
    .hostd__head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
    .hostd__head .muted { margin: 6px 0 0; }
    .host-hero { background: var(--surface); border-radius: var(--r-card); padding: 28px 22px; margin-top: 18px;
      display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
    .host-hero .h2, .host-hero p { margin: 0; }
    .host-hero__icon { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%; background: var(--soft); }
    .host-hero__list { display: flex; flex-direction: column; gap: 10px; margin: 6px 0 10px; }
    .host-hero__list li { display: flex; gap: 10px; align-items: flex-start; }
    .host-stats { display: grid; grid-template-columns: 1fr; gap: 10px; margin: 18px 0 8px; }
    .host-stat { background: var(--surface); border-radius: var(--r-card); padding: 16px 18px; display: flex; flex-direction: column; gap: 2px; }
    .host-stat strong { font-size: 22px; font-weight: 500; letter-spacing: -0.01em; }
    .host-grid { display: grid; gap: 8px; }
    .host-grid > section { margin-top: 16px; }
    .host-list { display: flex; flex-direction: column; gap: 10px; }
    .listing { display: grid; grid-template-columns: 72px 1fr; gap: 12px; background: var(--surface); border-radius: var(--r-card); padding: 12px; }
    .listing__img { width: 72px; height: 72px; border-radius: var(--r-thumb); object-fit: cover; background: var(--soft); }
    .listing__main { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .listing__main p { margin: 0; }
    .listing__name { font-weight: 500; }
    .listing__note { margin-top: 2px !important; }
    .listing__reason { display: flex; gap: 6px; align-items: flex-start; background: var(--soft); border-radius: 14px; padding: 10px 12px; font-size: 14px; margin-top: 4px !important; }
    .listing__reason app-icon { flex: none; margin-top: 2px; }
    .listing__reason strong { font-weight: 500; }
    .listing__actions { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 6px; }
    .hb { background: var(--surface); border-radius: var(--r-card); padding: 14px; display: flex; flex-direction: column; gap: 8px; }
    .hb p { margin: 0; }
    .hb__top { display: flex; align-items: center; gap: 10px; }
    .hb__main { flex: 1; min-width: 0; }
    .hb__money strong { font-weight: 500; }
    .hb__actions { display: flex; flex-wrap: wrap; gap: 6px; }
    .hd-warn { margin: 0; color: var(--muted); }
    .hd-area { height: auto; min-height: 96px; padding: 12px 18px; border-radius: 22px; resize: vertical; line-height: 1.45; }
    .host-empty { background: var(--surface); border-radius: var(--r-card); padding: 18px; margin: 0; }
    @media (min-width: 960px) {
      .host-stats { grid-template-columns: repeat(3, 1fr); gap: 20px; margin-top: 24px; }
      .host-grid { grid-template-columns: 1.3fr 1fr; gap: 28px; align-items: start; }
      .host-hero { padding: 40px; max-width: 640px; }
    }
  `,
})
export class HostDashboard {
  protected host = inject(HostStore);
  protected auth = inject(AuthStore);
  private toast = inject(ToastStore);
  protected readonly status = STATUS;
  protected readonly demo = DEMO;
  protected readonly pct = COMMISSION * 100;
  protected toRemove = signal<Dacha | null>(null);
  protected toCancel = signal<HostBooking | null>(null);
  protected cancelReason = signal('');
  private names = computed(() => new Map(this.host.listings().map((d) => [d.id, d.name])));

  regionName(d: Dacha) {
    return REGION_NAMES[d.region];
  }

  dachaName(b: HostBooking) {
    return this.names().get(b.booking.dachaId) ?? '';
  }

  payout(b: HostBooking) {
    return hostPayout(b.booking.subtotal);
  }

  phone(p: string) {
    return formatPhone(p);
  }

  setStatus(d: Dacha, status: ListingStatus) {
    return this.run(
      () => this.host.setStatus(d.id, status),
      status === 'published' ? 'E’lon faol — qidiruvda ko‘rinadi' : 'E’lon to‘xtatildi',
    );
  }

  arrive(b: HostBooking) {
    return this.run(() => this.host.confirmArrival(b.booking.id), 'Tasdiqlandi. Mehmonga bonus ballari berildi');
  }

  askCancel(b: HostBooking) {
    this.cancelReason.set('');
    this.toCancel.set(b);
  }

  confirmCancel() {
    const b = this.toCancel();
    const reason = this.cancelReason().trim();
    this.toCancel.set(null);
    if (!b) return Promise.resolve();
    return this.run(() => this.host.cancelBooking(b.booking.id, reason), 'Bron bekor qilindi. Mehmonga pul to‘liq qaytariladi');
  }

  remove() {
    const d = this.toRemove();
    this.toRemove.set(null);
    if (d) return this.run(() => this.host.remove(d.id), 'E’lon o‘chirildi');
    return Promise.resolve();
  }

  /** Runs a server action and reports the outcome. */
  private async run(action: () => Promise<unknown>, done: string) {
    try {
      await action();
      this.toast.show(done);
    } catch (err) {
      this.toast.show((err as Error).message);
    }
  }
}

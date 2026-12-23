import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DEMO } from '../../core/config';
import { AMENITY_LABELS, DACHA_TYPES, REGION_NAMES } from '../../core/data/mock-data';
import { AdminListing, Dacha } from '../../core/models';
import { COMMISSION } from '../../core/pricing';
import { AdminStore, AdminTab } from '../../core/state/admin.store';
import { ToastStore } from '../../core/state/toast.store';
import { formatPhone } from '../../core/util/format';
import { BottomSheet } from '../../shared/bottom-sheet';
import { Icon } from '../../shared/icon';
import { LongDatePipe, NumPipe, RangePipe, SumPipe } from '../../shared/pipes';
import { Toggle } from '../../shared/toggle';

const TABS: { id: AdminTab; label: string }[] = [
  { id: 'review', label: 'Tekshiruvda' },
  { id: 'published', label: 'Faol' },
  { id: 'rejected', label: 'Rad etilgan' },
  { id: 'paused', label: 'To‘xtatilgan' },
  { id: 'bookings', label: 'Bronlar' },
];

const REASONS = [
  'Rasmlar sifatsiz yoki dachaga tegishli emas',
  'Narx noto‘g‘ri ko‘rsatilgan',
  'Manzil yoki ma’lumotlar to‘liq emas',
  'Uy egasi bilan bog‘lanib bo‘lmadi',
  'Mehmonlardan shikoyat tushdi',
];

const BOOKING_STATUS: Record<string, string> = {
  awaiting_payment: 'To‘lov kutilmoqda',
  pending: 'Kutilmoqda',
  completed: 'Yakunlangan',
  expired: 'To‘lanmagan',
  cancelled: 'Bekor qilingan',
};

@Component({
  selector: 'app-admin',
  imports: [FormsModule, RouterLink, Icon, Toggle, BottomSheet, SumPipe, NumPipe, RangePipe, LongDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page page--tabs adm">
      <header class="page-head">
        <h1 class="h1">Boshqaruv paneli</h1>
        <p class="muted">E’lonlarni tekshirish, bronlar va umumiy ko‘rsatkichlar.</p>
        @if (demo) {
          <p class="adm__demo meta"><app-icon name="info" [size]="16" /> Demo rejim: panel hamma uchun ochiq. Serverda faqat administratorlar kiradi.</p>
        }
      </header>

      @if (store.stats(); as s) {
        <ul class="adm-stats" aria-label="Ko‘rsatkichlar">
          <li class="adm-stat"><span class="meta">Tekshiruvni kutmoqda</span><strong>{{ s.listings.review }}</strong>
            <span class="meta">e’lon</span></li>
          <li class="adm-stat"><span class="meta">Faol e’lonlar</span><strong>{{ s.listings.published }}</strong>
            <span class="meta">{{ s.listings.rejected }} rad etilgan · {{ s.listings.paused }} to‘xtatilgan</span></li>
          <li class="adm-stat"><span class="meta">Bronlar</span><strong>{{ s.bookings | num }}</strong>
            <span class="meta">{{ s.upcoming }} tasi oldinda · {{ s.users | num }} foydalanuvchi</span></li>
          <li class="adm-stat"><span class="meta">Aylanma</span><strong>{{ s.turnover | sum }}</strong>
            <span class="meta">xizmat haqi ({{ pct }}%): {{ s.commission | sum }}</span>
            @if (s.payoutHeld !== undefined) {
              <span class="meta">Uy egalariga: {{ s.payoutHeld | sum }} kutilmoqda · {{ s.payoutReleased ?? 0 | sum }} o‘tkazildi</span>
            }</li>
        </ul>
      }

      <div class="chips-row adm__tabs" role="tablist" aria-label="Bo‘limlar">
        @for (t of tabs; track t.id) {
          <button type="button" role="tab" class="chip" [class.is-active]="store.tab() === t.id"
            [attr.aria-selected]="store.tab() === t.id" (click)="store.load(t.id)">
            {{ t.label }}
            @if (t.id !== 'bookings' && store.stats(); as s) {
              <span class="adm__count">{{ s.listings[t.id] }}</span>
            }
          </button>
        }
      </div>

      @if (store.error()) {
        <p class="error" role="alert">{{ store.error() }}</p>
      }

      <section class="adm__body" role="tabpanel" [attr.aria-busy]="store.loading()">
        @if (store.tab() === 'bookings') {
          @if (store.bookings().length) {
            <ul class="adm-list">
              @for (b of store.bookings(); track b.booking.id) {
                <li class="ab">
                  <div class="ab__main">
                    <p class="ab__title">{{ b.dachaName }}</p>
                    <p class="meta">{{ b.booking.checkIn | range: b.booking.checkOut }} · {{ b.booking.nights }} kecha · {{ b.booking.guests }} mehmon</p>
                    <p class="meta">{{ b.guestName }}@if (b.guestPhone) { · <a [href]="'tel:' + b.guestPhone">{{ phone(b.guestPhone) }}</a>}</p>
                  </div>
                  <div class="ab__money">
                    <strong>{{ b.booking.subtotal | sum }}</strong>
                    <span class="meta">to‘landi {{ b.booking.paid | sum }}@if (b.booking.pointsUsed) { + {{ b.booking.pointsUsed }} ball}</span>
                    @if (b.payout; as p) {
                      <span class="meta" [class.ab__err]="p.error" [attr.title]="p.error || null">uy egasiga {{ p.amount | sum }} ·
                        {{ p.status === 'released' ? 'o‘tkazildi' : p.error ? 'xato, qayta urinadi' : 'kelgach o‘tkaziladi' }}</span>
                    }
                    <span class="pill" [class.pill--dark]="b.booking.status === 'pending'" [class.pill--soft]="b.booking.status !== 'pending'">
                      {{ bookingStatus[b.booking.status] }}</span>
                  </div>
                </li>
              }
            </ul>
          } @else if (!store.loading()) {
            <p class="adm-empty muted">Hali bron yo‘q.</p>
          }
        } @else {
          @if (store.listings().length) {
            <ul class="adm-list">
              @for (l of store.listings(); track l.dacha.id) {
                <li class="al" [class.al--full]="store.tab() === 'review'">
                  <div class="al__photos">
                    @for (p of l.dacha.photos.slice(0, store.tab() === 'review' ? 4 : 1); track $index) {
                      <img [src]="p" alt="" loading="lazy" />
                    }
                  </div>
                  <div class="al__main">
                    <div class="al__head">
                      <div>
                        <p class="al__name">{{ l.dacha.name }}</p>
                        <p class="meta">{{ typeName(l.dacha) }} · {{ l.dacha.village }}, {{ regionName(l.dacha) }} · {{ l.dacha.maxGuests }} kishigacha · {{ l.dacha.bedrooms }} xona</p>
                      </div>
                      @if (l.dacha.verified) {
                        <span class="pill pill--soft"><app-icon name="shield-check" [size]="14" /> Tekshirilgan</span>
                      }
                    </div>
                    <p class="al__prices">
                      <span><span class="meta">Ish kuni</span> {{ l.dacha.pricePerNight | sum }}</span>
                      <span><span class="meta">Juma–shanba</span> {{ l.dacha.weekendPrice | sum }}</span>
                      <span><span class="meta">Depozit</span> {{ l.dacha.deposit | sum }}</span>
                      <span><span class="meta">Kamida</span> {{ l.dacha.minNights }} kecha</span>
                    </p>
                    @if (store.tab() === 'review') {
                      <p class="al__desc">{{ l.dacha.description }}</p>
                      <p class="meta">{{ amenities(l.dacha) }}</p>
                      @if (l.dacha.rules.length) {
                        <p class="meta">Qoidalar: {{ l.dacha.rules.join(' · ') }}</p>
                      }
                    }
                    <p class="al__owner meta">
                      <app-icon name="user" [size]="16" /> {{ l.ownerName }}
                      @if (l.ownerPhone) { · <a [href]="'tel:' + l.ownerPhone">{{ phone(l.ownerPhone) }}</a> }
                      @if (l.dacha.createdAt) { · {{ l.dacha.createdAt | longDate }} }
                    </p>
                    @if (l.dacha.rejectReason) {
                      <p class="al__reason"><app-icon name="info" [size]="16" /> {{ l.dacha.rejectReason }}</p>
                    }
                    <div class="al__actions">
                      @switch (store.tab()) {
                        @case ('review') {
                          <label class="al__verify meta">
                            <app-toggle [(checked)]="verify" label="Tekshirilgan belgisi" /> “Tekshirilgan” belgisi
                          </label>
                          <button type="button" class="btn btn--primary btn--sm" [disabled]="busy()" (click)="approve(l)">
                            <app-icon name="check" [size]="18" /> Tasdiqlash</button>
                          <button type="button" class="btn btn--outline btn--sm" [disabled]="busy()" (click)="openReject(l)">Rad etish</button>
                        }
                        @case ('published') {
                          <a class="chip chip--sm" [routerLink]="['/dacha', l.dacha.id]">Ko‘rish</a>
                          <button type="button" class="chip chip--sm" (click)="openReject(l)">Yashirish</button>
                        }
                        @case ('rejected') {
                          <button type="button" class="chip chip--sm" [disabled]="busy()" (click)="approve(l)">Qayta faollashtirish</button>
                        }
                        @case ('paused') {
                          <span class="meta">Uy egasi o‘zi to‘xtatgan.</span>
                        }
                      }
                    </div>
                  </div>
                </li>
              }
            </ul>
          } @else if (!store.loading()) {
            <p class="adm-empty muted">{{ emptyText() }}</p>
          }
        }
      </section>
    </main>

    <app-bottom-sheet [open]="!!rejecting()" (openChange)="!$event && rejecting.set(null)"
      [title]="rejecting()?.dacha?.status === 'published' ? 'E’lonni yashirish' : 'E’lonni rad etish'">
      <p class="muted">Sabab uy egasiga ko‘rsatiladi. U e’lonni tuzatib, qayta yuborishi mumkin.</p>
      <div class="chip-wrap">
        @for (r of reasons; track r) {
          <button type="button" class="chip chip--sm" [class.is-active]="reason() === r" [attr.aria-pressed]="reason() === r" (click)="reason.set(r)">{{ r }}</button>
        }
      </div>
      <label class="field adm__field">
        <span class="field__label">Sabab</span>
        <textarea class="input adm__reason" name="reason" rows="3" maxlength="300" [ngModel]="reason()" (ngModelChange)="reason.set($event)"
          placeholder="Masalan: rasmlarda boshqa uy ko‘rsatilgan"></textarea>
      </label>
      <div sheet-footer class="sheet__footer">
        <button type="button" class="btn btn--outline" (click)="rejecting.set(null)">Bekor qilish</button>
        <button type="button" class="btn btn--primary" [disabled]="reason().trim().length < 5 || busy()" (click)="reject()">
          {{ rejecting()?.dacha?.status === 'published' ? 'Yashirish' : 'Rad etish' }}</button>
      </div>
    </app-bottom-sheet>
  `,
  styles: `
    .page-head .muted { margin: 6px 0 0; }
    .adm__demo { display: flex; gap: 6px; align-items: center; margin: 10px 0 0; }
    .adm-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 18px 0 6px; }
    .adm-stat { background: var(--surface); border-radius: var(--r-card); padding: 14px 16px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .adm-stat strong { font-size: 18px; font-weight: 500; letter-spacing: -0.01em; }
    .adm__tabs { margin-top: 14px; margin-bottom: 4px; }
    .adm__count { display: inline-grid; place-items: center; min-width: 22px; height: 22px; padding: 0 6px; margin-left: 6px;
      border-radius: var(--r-pill); background: var(--soft); color: var(--text); font-size: 12.5px; }
    .chip.is-active .adm__count { background: var(--on-ink); color: var(--ink); }
    .adm__body { margin-top: 12px; }
    .adm-list { display: flex; flex-direction: column; gap: 10px; }
    .adm-empty { background: var(--surface); border-radius: var(--r-card); padding: 18px; margin: 0; }
    .al { display: grid; grid-template-columns: 80px 1fr; gap: 12px; background: var(--surface); border-radius: var(--r-card); padding: 12px; }
    .al p { margin: 0; }
    .al__photos img { width: 80px; height: 80px; border-radius: var(--r-thumb); object-fit: cover; background: var(--soft); display: block; }
    .al--full { grid-template-columns: 1fr; padding: 14px; }
    .al--full .al__photos { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
    .al--full .al__photos img { width: 100%; height: auto; aspect-ratio: 4 / 3; }
    .al__main { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
    .al__head { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 6px 10px; align-items: flex-start; }
    .al__head > div { flex: 1 1 220px; min-width: 0; }
    .al__name { font-weight: 500; font-size: 16px; }
    .al__prices { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 14px; }
    .al__desc { font-size: 14.5px; line-height: 1.5; }
    .al__owner { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
    .al__reason { display: flex; gap: 6px; align-items: flex-start; background: var(--soft); border-radius: 14px; padding: 10px 12px; font-size: 14px; }
    .al__reason app-icon { flex: none; margin-top: 2px; }
    .al__actions { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
    .al__verify { display: flex; align-items: center; gap: 8px; margin-right: auto; }
    .ab { display: flex; justify-content: space-between; gap: 12px; background: var(--surface); border-radius: var(--r-card); padding: 14px; }
    .ab p { margin: 0; }
    .ab__main { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .ab__title { font-weight: 500; }
    .ab__err { color: #c0392b; }
    .ab__money { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; text-align: right; flex: none; }
    .ab__money strong { font-weight: 500; }
    .adm__field { margin-top: 16px; }
    .adm__reason { height: auto; min-height: 88px; padding: 12px 16px; resize: vertical; }
    .btn--sm { height: 42px; padding: 0 18px; }
    @media (max-width: 520px) {
      .ab { flex-direction: column; }
      .ab__money { align-items: flex-start; text-align: left; }
      .al__verify { width: 100%; }
    }
    @media (min-width: 960px) {
      .adm-stats { grid-template-columns: repeat(4, 1fr); gap: 20px; margin-top: 24px; }
      .adm-stat strong { font-size: 22px; }
      .al--full { grid-template-columns: 320px 1fr; gap: 20px; padding: 16px; }
      .al--full .al__photos { grid-template-columns: 1fr 1fr; align-content: start; }
      .al--full .al__photos img:first-child { grid-column: 1 / -1; }
    }
  `,
})
export class Admin {
  protected store = inject(AdminStore);
  private toast = inject(ToastStore);
  protected readonly demo = DEMO;
  protected readonly tabs = TABS;
  protected readonly reasons = REASONS;
  protected readonly bookingStatus = BOOKING_STATUS;
  protected readonly pct = COMMISSION * 100;
  protected verify = true;
  protected reason = signal('');
  protected rejecting = signal<AdminListing | null>(null);
  protected busy = signal(false);
  protected emptyText = computed(() =>
    ({
      review: 'Tekshiruvni kutayotgan e’lon yo‘q.',
      published: 'Faol e’lon yo‘q.',
      rejected: 'Rad etilgan e’lon yo‘q.',
      paused: 'To‘xtatilgan e’lon yo‘q.',
      bookings: '',
    })[this.store.tab()],
  );

  constructor() {
    this.store.load();
  }

  regionName(d: Dacha) {
    return REGION_NAMES[d.region];
  }

  typeName(d: Dacha) {
    return DACHA_TYPES.find((t) => t.id === d.type)?.label ?? '';
  }

  amenities(d: Dacha) {
    return d.amenities.map((a) => AMENITY_LABELS[a]).join(' · ');
  }

  phone(p: string) {
    return formatPhone(p);
  }

  openReject(l: AdminListing) {
    this.reason.set('');
    this.rejecting.set(l);
  }

  approve(l: AdminListing) {
    const verified = l.dacha.status === 'review' ? this.verify : l.dacha.verified;
    return this.run(() => this.store.approve(l.dacha.id, verified), `“${l.dacha.name}” faol — qidiruvda ko‘rinadi`);
  }

  async reject() {
    const l = this.rejecting();
    if (!l) return;
    const live = l.dacha.status === 'published';
    await this.run(() => this.store.reject(l.dacha.id, this.reason()), live ? 'E’lon yashirildi' : 'E’lon rad etildi');
    this.rejecting.set(null);
  }

  private async run(action: () => Promise<void>, done: string) {
    this.busy.set(true);
    try {
      await action();
      this.toast.show(done);
    } catch (err) {
      this.toast.show((err as Error).message);
    }
    this.busy.set(false);
  }
}


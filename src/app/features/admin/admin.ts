import type { PrizeStats } from '../../core/models';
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
import { Icon, IconName } from '../../shared/icon';
import { LongDatePipe, NumPipe, RangePipe, SumPipe, PhotoPipe } from '../../shared/pipes';
import { Toggle } from '../../shared/toggle';
import { AdminAnalyticsPanel } from './admin-stats';

const TABS: { id: AdminTab; label: string; title: string; icon: IconName }[] = [
  { id: 'stats', label: 'Statistika', title: 'Sotuvlar statistikasi', icon: 'chart' },
  { id: 'review', label: 'Tekshiruvda', title: 'Tekshiruvni kutayotgan e’lonlar', icon: 'clock' },
  { id: 'published', label: 'Faol', title: 'Faol e’lonlar', icon: 'check' },
  { id: 'rejected', label: 'Rad etilgan', title: 'Rad etilgan e’lonlar', icon: 'x' },
  { id: 'paused', label: 'To‘xtatilgan', title: 'Uy egasi to‘xtatgan e’lonlar', icon: 'info' },
  { id: 'bookings', label: 'Bronlar', title: 'Barcha bronlar', icon: 'luggage' },
];

const BOOKING_FILTERS = [
  { id: 'all', label: 'Hammasi' },
  { id: 'pending', label: 'Kutilmoqda' },
  { id: 'awaiting_payment', label: 'To‘lov kutilmoqda' },
  { id: 'completed', label: 'Yakunlangan' },
  { id: 'cancelled', label: 'Bekor' },
] as const;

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
  imports: [PhotoPipe, FormsModule, RouterLink, Icon, Toggle, AdminAnalyticsPanel, BottomSheet, SumPipe, NumPipe, RangePipe, LongDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page page--tabs adm">
      <header class="page-head adm__head">
        <div>
          <p class="adm__eyebrow">Boshqaruv paneli</p>
          <h1 class="h1">Escape boshqaruvi</h1>
          <p class="muted">E’lonlarni tekshirish, bronlar va pul oqimi.</p>
        </div>
        @if (demo) {
          <p class="adm__demo meta"><app-icon name="info" [size]="16" /> Demo rejim: panel hamma uchun ochiq. Serverda faqat administratorlar kiradi.</p>
        }
      </header>

      @if (store.tab() !== 'stats' && store.stats(); as s) {
        <ul class="adm-stats" aria-label="Ko‘rsatkichlar">
          <li class="adm-stat adm-stat--dark">
            <span class="adm-stat__label"><app-icon name="coins" [size]="16" /> Aylanma</span>
            <strong>{{ s.turnover | sum }}</strong>
            <span class="adm-stat__sub">Xizmat haqi ({{ pct }}%): <b>{{ s.commission | sum }}</b></span>
          </li>
          <li class="adm-stat" [class.adm-stat--alert]="s.listings.review > 0">
            <span class="adm-stat__label"><app-icon name="clock" [size]="16" /> Tekshiruvni kutmoqda</span>
            <strong>{{ s.listings.review }} ta e’lon</strong>
            @if (s.listings.review) {
              <button type="button" class="link-btn adm-stat__sub" (click)="store.load('review')">Ko‘rib chiqish →</button>
            } @else {
              <span class="adm-stat__sub">Hammasi ko‘rib chiqilgan</span>
            }
          </li>
          <li class="adm-stat">
            <span class="adm-stat__label"><app-icon name="luggage" [size]="16" /> Bronlar</span>
            <strong>{{ s.bookings | num }}</strong>
            <span class="adm-stat__sub">{{ s.upcoming }} tasi oldinda · {{ s.users | num }} foydalanuvchi</span>
          </li>
          <li class="adm-stat">
            <span class="adm-stat__label"><app-icon name="credit-card" [size]="16" /> Uy egalariga</span>
            <strong>{{ s.payoutReleased ?? 0 | sum }}</strong>
            <span class="adm-stat__sub">o‘tkazildi · {{ s.payoutHeld ?? 0 | sum }} kutilmoqda</span>
          </li>
        </ul>
        @if (s.prizes; as w) {
          <div class="adm-wheel" aria-label="Omad barabani, shu oy">
            <span class="adm-wheel__title">🎡 Omad barabani · shu oy</span>
            <span>Aylantirish: <b>{{ w.spins | num }}</b></span>
            <span>Yutuq: <b>{{ w.won | num }}</b></span>
            <span>Xarajat: <b>{{ w.cost | sum }}</b> / fond {{ w.pool | sum }}</span>
            <span class="adm-wheel__bar" role="img" [attr.aria-label]="'Fonddan ' + wheelPct(w) + '% ishlatildi'"><i [style.width.%]="wheelPct(w)"></i></span>
          </div>
        }
      }

      <div class="adm-layout">
        <nav class="adm-nav" aria-label="Bo‘limlar">
          <div class="adm-nav__list" role="tablist">
            @for (t of tabs; track t.id) {
              <button type="button" role="tab" class="adm-nav__item" [class.is-active]="store.tab() === t.id"
                [attr.aria-selected]="store.tab() === t.id" (click)="store.load(t.id)">
                <app-icon [name]="t.icon" [size]="18" />
                <span>{{ t.label }}</span>
                @if (store.stats(); as s) {
                  @if (t.id === 'bookings') {
                    <span class="adm-nav__count">{{ s.bookings }}</span>
                  } @else if (t.id !== 'stats') {
                    <span class="adm-nav__count" [class.is-hot]="t.id === 'review' && s.listings.review">{{ s.listings[t.id] }}</span>
                  }
                }
              </button>
            }
          </div>
        </nav>

        <section class="adm__body" role="tabpanel" [attr.aria-busy]="store.loading()">
          <div class="adm__bar">
            <h2 class="section__title">{{ tabTitle() }}</h2>
            @if (store.tab() === 'bookings') {
              <div class="seg" role="radiogroup" aria-label="Holat">
                @for (f of bookingFilters; track f.id) {
                  <button type="button" role="radio" [attr.aria-checked]="bFilter() === f.id" [class.is-active]="bFilter() === f.id"
                    (click)="bFilter.set(f.id)">{{ f.label }}</button>
                }
              </div>
            }
          </div>

          @if (store.error()) {
            <p class="error" role="alert">{{ store.error() }}</p>
          }

          @if (store.tab() === 'stats') {
            <app-admin-stats />
          } @else if (store.tab() === 'bookings') {
            @if (shownBookings().length) {
              <div class="adm-table" role="table" aria-label="Bronlar">
                <div class="adm-table__row adm-table__head" role="row">
                  <span role="columnheader">Dacha va sana</span>
                  <span role="columnheader">Mehmon</span>
                  <span role="columnheader">Narx</span>
                  <span role="columnheader">Uy egasiga</span>
                  <span role="columnheader">Holat</span>
                </div>
                @for (b of shownBookings(); track b.booking.id) {
                  <div class="adm-table__row" role="row">
                    <span role="cell" class="adm-table__main">
                      <strong>{{ b.dachaName }}</strong>
                      <span class="meta">{{ b.booking.checkIn | range: b.booking.checkOut }} · {{ b.booking.nights }} kecha · {{ b.booking.guests }} mehmon</span>
                    </span>
                    <span role="cell" class="adm-table__guest">
                      <span>{{ b.guestName }}</span>
                      @if (b.guestPhone) { <a class="meta" [href]="'tel:' + b.guestPhone">{{ phone(b.guestPhone) }}</a> }
                    </span>
                    <span role="cell" class="adm-table__money">
                      <strong>{{ b.booking.subtotal | sum }}</strong>
                      <span class="meta">to‘landi {{ b.booking.paid | sum }}</span>
                    </span>
                    <span role="cell" class="adm-table__money">
                      @if (b.payout; as p) {
                        <strong>{{ p.amount | sum }}</strong>
                        <span class="meta" [class.ab__err]="p.error" [attr.title]="p.error || null">
                          {{ p.status === 'released' ? 'o‘tkazildi' : p.error ? 'xato, qayta urinadi' : 'kelgach o‘tkaziladi' }}</span>
                      } @else { <span class="meta">—</span> }
                    </span>
                    <span role="cell"><span class="st" [class]="'st st--' + b.booking.status">{{ bookingStatus[b.booking.status] }}</span></span>
                  </div>
                }
              </div>
            } @else if (!store.loading()) {
              <div class="adm-empty"><app-icon name="luggage" [size]="26" /><p>{{ store.bookings().length ? 'Bu holatda bron yo‘q.' : 'Hali bron yo‘q.' }}</p></div>
            }
          } @else if (store.tab() === 'review') {
            @if (store.listings().length) {
              <ul class="adm-review">
                @for (l of store.listings(); track l.dacha.id) {
                  @let c = checks(l.dacha);
                  <li class="rv">
                    <div class="rv__gallery">
                      @for (p of l.dacha.photos.slice(0, 5); track $index; let i = $index) {
                        <img [src]="p" alt="" loading="lazy" [class.rv__cover]="i === 0" />
                      }
                      <span class="rv__count">{{ l.dacha.photos.length }} ta rasm</span>
                    </div>
                    <div class="rv__main">
                      <div class="rv__head">
                        <div>
                          <p class="rv__name">{{ l.dacha.name }}</p>
                          <p class="meta">{{ typeName(l.dacha) }} · {{ l.dacha.village }}, {{ regionName(l.dacha) }} · {{ l.dacha.maxGuests }} kishigacha · {{ l.dacha.bedrooms }} yotoqxona · {{ l.dacha.areaM2 }} m²</p>
                        </div>
                        @if (l.dacha.createdAt) { <span class="meta rv__date">{{ l.dacha.createdAt | longDate }}</span> }
                      </div>
                      <ul class="rv__prices">
                        <li><span class="meta">Ish kuni</span><strong>{{ l.dacha.pricePerNight | sum }}</strong></li>
                        <li><span class="meta">Juma–shanba</span><strong>{{ l.dacha.weekendPrice | sum }}</strong></li>
                        <li><span class="meta">Depozit</span><strong>{{ l.dacha.deposit | sum }}</strong></li>
                        <li><span class="meta">Kamida</span><strong>{{ l.dacha.minNights }} kecha</strong></li>
                      </ul>
                      <p class="rv__desc">{{ l.dacha.description }}</p>
                      @if (l.dacha.amenities.length) {
                        <div class="rv__tags">
                          @for (a of l.dacha.amenities; track a) { <span class="tag">{{ amenityLabels[a] }}</span> }
                        </div>
                      }
                      @if (l.dacha.rules.length) {
                        <p class="meta">Qoidalar: {{ l.dacha.rules.join(' · ') }}</p>
                      }
                      <div class="rv__side">
                        <div class="rv__owner">
                          <span class="avatar-sm" aria-hidden="true">{{ (l.ownerName || '?').charAt(0).toUpperCase() }}</span>
                          <span><strong>{{ l.ownerName || 'Uy egasi' }}</strong><span class="meta">Uy egasi</span></span>
                          @if (l.ownerPhone) {
                            <a class="btn btn--outline btn--sm" [href]="'tel:' + l.ownerPhone"><app-icon name="phone" [size]="16" /> {{ phone(l.ownerPhone) }}</a>
                          }
                        </div>
                        <ul class="rv__checks" aria-label="Avtomatik tekshiruv">
                          @for (k of c; track k.label) {
                            <li [class.is-ok]="k.ok"><app-icon [name]="k.ok ? 'check' : 'info'" [size]="15" /> {{ k.label }}</li>
                          }
                        </ul>
                      </div>
                      <div class="rv__actions">
                        <label class="al__verify meta">
                          <app-toggle [(checked)]="verify" label="Tekshirilgan belgisi" /> “Tekshirilgan” belgisi
                        </label>
                        <button type="button" class="btn btn--outline" [disabled]="busy()" (click)="openReject(l)">Rad etish</button>
                        <button type="button" class="btn btn--primary" [disabled]="busy()" (click)="approve(l)">
                          <app-icon name="check" [size]="18" /> Tasdiqlash</button>
                      </div>
                    </div>
                  </li>
                }
              </ul>
            } @else if (!store.loading()) {
              <div class="adm-empty"><app-icon name="check" [size]="26" /><p>{{ emptyText() }}</p></div>
            }
          } @else {
            @if (store.listings().length) {
              <ul class="adm-grid">
                @for (l of store.listings(); track l.dacha.id) {
                  <li class="ac">
                    <div class="ac__media">
                      <img [src]="l.dacha.photos[0] | photo: 480" alt="" loading="lazy" />
                      @if (l.dacha.verified) { <span class="photo-tag"><app-icon name="shield-check" [size]="13" /> Tekshirilgan</span> }
                    </div>
                    <div class="ac__body">
                      <p class="ac__name">{{ l.dacha.name }}</p>
                      <p class="meta">{{ l.dacha.village }}, {{ regionName(l.dacha) }} · {{ l.dacha.pricePerNight | sum }}</p>
                      <p class="meta ac__owner"><app-icon name="user" [size]="14" /> {{ l.ownerName || 'Uy egasi' }}
                        @if (l.ownerPhone) { · <a [href]="'tel:' + l.ownerPhone">{{ phone(l.ownerPhone) }}</a> }</p>
                      @if (l.dacha.rejectReason) {
                        <p class="al__reason"><app-icon name="info" [size]="15" /> {{ l.dacha.rejectReason }}</p>
                      }
                      <div class="ac__actions">
                        @switch (store.tab()) {
                          @case ('published') {
                            <a class="btn btn--outline btn--sm" [routerLink]="['/dacha', l.dacha.id]">Ko‘rish</a>
                            <button type="button" class="btn btn--outline btn--sm" (click)="openReject(l)">Yashirish</button>
                          }
                          @case ('rejected') {
                            <button type="button" class="btn btn--primary btn--sm" [disabled]="busy()" (click)="approve(l)">Qayta faollashtirish</button>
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
              <div class="adm-empty"><app-icon name="home" [size]="26" /><p>{{ emptyText() }}</p></div>
            }
          }
        </section>
      </div>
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
    .adm__head { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px 24px; flex-wrap: wrap; }
    .adm__head .muted { margin: 6px 0 0; }
    .adm__eyebrow { margin: 0 0 4px; font-size: 13px; font-weight: 500; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; }
    .adm__demo { display: flex; gap: 6px; align-items: center; margin: 0; padding: 8px 14px; border-radius: 99px; background: var(--surface); }

    .adm-stats { list-style: none; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 20px 0 6px; }
    .adm-stat { background: var(--surface); border-radius: var(--r-card); padding: 16px 18px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .adm-stat__label { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--muted); }
    .adm-stat strong { font-size: 19px; font-weight: 600; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .adm-stat__sub { font-size: 13px; color: var(--muted); text-align: left; padding: 0; }
    .adm-stat__sub b { font-weight: 600; }
    .adm-stat--dark, .adm-stat:last-child { grid-column: 1 / -1; }
    .adm-stat--dark { background: #141414; color: #fff; }
    .adm-stat--dark strong { color: #ffd21f; font-size: 24px; }
    .adm-stat--dark .adm-stat__label, .adm-stat--dark .adm-stat__sub { color: rgb(255 255 255 / 0.7); }
    .adm-stat--alert { background: #ffd21f; color: #141414; }
    .adm-stat--alert .adm-stat__label, .adm-stat--alert .adm-stat__sub { color: #141414; }

    .adm-layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: 16px; margin-top: 18px; align-items: start; }
    .adm-nav__list { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; padding-bottom: 2px; }
    .adm-nav__item { display: inline-flex; align-items: center; gap: 8px; flex: none; height: 44px; padding: 0 14px; border-radius: 99px;
      border: 1px solid var(--border); background: var(--surface); color: var(--text); font: inherit; font-size: 14.5px; cursor: pointer; }
    .adm-nav__item.is-active { background: #141414; border-color: #141414; color: #fff; }
    .adm-nav__count { min-width: 22px; height: 22px; padding: 0 7px; border-radius: 99px; background: var(--soft); color: var(--text);
      display: inline-grid; place-items: center; font-size: 12px; font-weight: 600; }
    .adm-nav__count.is-hot { background: #ffd21f; color: #141414; }
    .adm-nav__item.is-active .adm-nav__count { background: rgb(255 255 255 / 0.16); color: #fff; }
    .adm-nav__item.is-active .adm-nav__count.is-hot { background: #ffd21f; color: #141414; }

    .adm__body { min-width: 0; }
    .adm__bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; }
    .adm__bar .section__title { margin: 0; }
    .seg { display: inline-flex; padding: 4px; border-radius: 99px; background: var(--surface); border: 1px solid var(--border); overflow-x: auto; max-width: 100%; }
    .seg button { border: 0; background: none; font: inherit; font-size: 13.5px; padding: 7px 14px; border-radius: 99px; color: var(--muted);
      cursor: pointer; white-space: nowrap; }
    .seg button.is-active { background: #141414; color: #fff; }
    .adm-empty { background: var(--surface); border-radius: var(--r-card); padding: 36px 20px; display: flex; flex-direction: column; align-items: center;
      gap: 10px; color: var(--muted); text-align: center; }
    .adm-empty p { margin: 0; }

    /* Review queue */
    .adm-review { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 16px; }
    .rv { background: var(--surface); border-radius: var(--r-card); overflow: hidden; display: grid; }
    .rv p { margin: 0; }
    .rv__gallery { position: relative; display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; padding: 4px; }
    .rv__gallery img { width: 100%; aspect-ratio: 1; object-fit: cover; border-radius: 14px; background: var(--soft); display: block; }
    .rv__gallery .rv__cover { grid-column: 1 / -1; aspect-ratio: 16 / 9; }
    .rv__count { position: absolute; top: 14px; left: 14px; padding: 4px 12px; border-radius: 99px; background: rgb(0 0 0 / 0.65); color: #fff; font-size: 12.5px; }
    .rv__main { padding: 16px 18px 18px; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
    .rv__head { display: flex; justify-content: space-between; gap: 6px 12px; flex-wrap: wrap; }
    .rv__head > div { flex: 1 1 260px; min-width: 0; }
    .rv__name { font-size: 19px; font-weight: 600; }
    .rv__prices { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
    .rv__prices li { background: var(--soft); border-radius: 14px; padding: 10px 12px; display: flex; flex-direction: column; gap: 2px; }
    .rv__prices strong { font-weight: 600; font-size: 14.5px; }
    .rv__desc { line-height: 1.55; white-space: pre-line; }
    .rv__tags { display: flex; flex-wrap: wrap; gap: 6px; }
    .rv__side { display: grid; gap: 12px; }
    .rv__owner { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; padding: 12px; border-radius: 16px; border: 1px solid var(--border); }
    .rv__owner > span:nth-child(2) { display: flex; flex-direction: column; flex: 1; min-width: 120px; }
    .rv__checks { list-style: none; margin: 0; padding: 12px 14px; border-radius: 16px; background: var(--soft); display: grid; gap: 6px; font-size: 13.5px; }
    .rv__checks li { display: flex; align-items: center; gap: 8px; color: #b3261e; }
    .rv__checks li.is-ok { color: var(--text); }
    .rv__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; padding-top: 14px; border-top: 1px solid var(--border); }
    .rv__actions .btn, .rv__owner .btn { display: inline-flex; align-items: center; gap: 6px; }
    .al__verify { display: flex; align-items: center; gap: 8px; margin-right: auto; }

    /* Listing grid */
    .adm-grid { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
    .ac { background: var(--surface); border-radius: var(--r-card); overflow: hidden; display: flex; flex-direction: column; }
    .ac p { margin: 0; }
    .ac__media { position: relative; aspect-ratio: 16 / 10; background: var(--soft); }
    .ac__media img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .ac__media .photo-tag { top: 10px; left: 10px; }
    .ac__body { padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 6px; flex: 1; }
    .ac__name { font-weight: 500; font-size: 16px; }
    .ac__owner { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; }
    .ac__actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: auto; padding-top: 8px; }
    .al__reason { display: flex; gap: 6px; align-items: flex-start; background: #fdecea; border-radius: 14px; padding: 10px 12px; font-size: 13.5px; }
    .al__reason app-icon { flex: none; margin-top: 2px; }

    /* Bookings table */
    .adm-table { background: var(--surface); border-radius: var(--r-card); overflow: hidden; }
    .adm-table__row { display: grid; gap: 6px 14px; padding: 14px 16px; border-top: 1px solid var(--border); align-items: center; }
    .adm-table__row:first-child { border-top: 0; }
    .adm-table__head { display: none; }
    .adm-table__main, .adm-table__guest, .adm-table__money { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .adm-table__main strong, .adm-table__money strong { font-weight: 500; }
    .ab__err { color: #b3261e; }
    .st { display: inline-block; padding: 4px 10px; border-radius: 99px; font-size: 12.5px; font-weight: 500; background: var(--soft); white-space: nowrap; }
    .st--pending { background: #ffd21f; color: #141414; }
    .st--completed { background: #141414; color: #fff; }
    .st--cancelled, .st--expired { background: #fdecea; color: #b3261e; }

    .adm__field { margin-top: 16px; }
    .adm__reason { height: auto; min-height: 88px; padding: 12px 16px; resize: vertical; }
    .btn--sm { height: 38px; padding: 0 16px; font-size: 14px; }

    @media (min-width: 720px) {
      .adm-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .rv__prices { grid-template-columns: repeat(4, 1fr); }
      .rv__side { grid-template-columns: 1fr 1fr; align-items: start; }
      .adm-table__row { grid-template-columns: minmax(0, 2fr) minmax(0, 1.3fr) minmax(0, 1fr) minmax(0, 1.1fr) 130px; }
      .adm-table__head { display: grid; padding: 12px 16px; background: var(--soft); font-size: 12.5px; color: var(--muted); font-weight: 500;
        text-transform: uppercase; letter-spacing: 0.04em; }
    }
    @media (min-width: 960px) {
      .adm-stats { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; margin-top: 26px; }
      .adm-stat { padding: 20px 22px; }
      .adm-stat--dark, .adm-stat:last-child { grid-column: auto; }
      .adm-stat strong { font-size: 22px; }
      .rv { grid-template-columns: minmax(300px, 0.9fr) minmax(0, 1.4fr); }
      .rv__gallery { align-content: start; padding: 8px; gap: 6px; }
      .rv__main { padding: 22px 24px 24px; }
    }
    @media (min-width: 1180px) {
      .adm-layout { grid-template-columns: 230px minmax(0, 1fr); gap: 28px; }
      .adm-nav { position: sticky; top: 96px; }
      .adm-nav__list { flex-direction: column; gap: 4px; overflow: visible; }
      .adm-nav__item { height: 48px; border: 0; background: none; border-radius: 14px; width: 100%; }
      .adm-nav__item span:nth-of-type(1) { flex: 1; text-align: left; }
      .adm-nav__item:hover:not(.is-active) { background: var(--surface); }
      .adm-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
  `,
})
export class Admin {
  protected wheelPct(w: PrizeStats) {
    return w.pool ? Math.min(100, Math.round((w.cost / w.pool) * 100)) : 0;
  }

  protected store = inject(AdminStore);
  private toast = inject(ToastStore);
  protected readonly demo = DEMO;
  protected readonly tabs = TABS;
  protected readonly reasons = REASONS;
  protected readonly bookingStatus = BOOKING_STATUS;
  protected readonly pct = COMMISSION * 100;
  protected readonly bookingFilters = BOOKING_FILTERS;
  protected readonly amenityLabels = AMENITY_LABELS;
  protected bFilter = signal<(typeof BOOKING_FILTERS)[number]['id']>('all');
  protected shownBookings = computed(() => {
    const f = this.bFilter();
    return f === 'all' ? this.store.bookings() : this.store.bookings().filter((b) => b.booking.status === f);
  });
  protected tabTitle = computed(() => TABS.find((t) => t.id === this.store.tab())?.title ?? '');

  /** What a moderator checks first; flagged items are worth a call to the owner. */
  checks(d: Dacha) {
    return [
      { ok: d.photos.length >= 5, label: `${d.photos.length} ta rasm${d.photos.length < 5 ? ' (5 tadan kam)' : ''}` },
      { ok: d.description.trim().length >= 120, label: d.description.trim().length >= 120 ? 'Tavsif batafsil' : 'Tavsif qisqa' },
      { ok: !!d.location, label: d.location ? 'Xaritada belgilangan' : 'Xaritada joy yo‘q' },
      { ok: d.weekendPrice <= d.pricePerNight * 2.5, label: d.weekendPrice <= d.pricePerNight * 2.5 ? 'Narxlar mos' : 'Dam olish narxi juda baland' },
      { ok: d.amenities.length >= 3, label: `${d.amenities.length} ta qulaylik` },
    ];
  }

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
      stats: '',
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


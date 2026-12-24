import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { REGION_NAMES } from '../../core/data/mock-data';
import { DEMO } from '../../core/config';
import { Dacha, HostBooking, ListingStatus } from '../../core/models';
import { AuthStore } from '../../core/state/auth.store';
import { COMMISSION, HostStore, hostPayout, hostShareOf } from '../../core/state/host.store';
import { ToastStore } from '../../core/state/toast.store';
import { addDays, formatPhone, todayIso } from '../../core/util/format';
import { BottomSheet } from '../../shared/bottom-sheet';
import { Icon } from '../../shared/icon';
import { RangePipe, SumPipe, PhotoPipe } from '../../shared/pipes';

const STATUS: Record<ListingStatus, string> = {
  review: 'Tekshiruvda',
  published: 'Faol',
  paused: 'To‘xtatilgan',
  rejected: 'Rad etilgan',
};

@Component({
  selector: 'app-host-dashboard',
  imports: [PhotoPipe, NgTemplateOutlet, RouterLink, Icon, SumPipe, RangePipe, BottomSheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page page--tabs hostd">
      <header class="page-head hostd__head">
        <div>
          <p class="hostd__eyebrow">Uy egasi kabineti</p>
          <h1 class="h1">Salom, {{ auth.firstName() }}</h1>
          <p class="muted">Dachalaringiz, kalendar, bronlar va daromad — hammasi bir joyda.</p>
        </div>
        @if (host.listings().length) {
          <a class="btn btn--primary hostd__add" routerLink="/host/new"><app-icon name="plus" [size]="18" /> Dacha qo‘shish</a>
        }
      </header>

      @if (!host.loaded()) {
        <p class="muted">Yuklanmoqda…</p>
      } @else if (!host.listings().length) {
        <section class="host-hero">
          <div class="host-hero__text">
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
          </div>
          <ol class="host-hero__steps">
            <li><strong>1</strong><span><b>E’lon yarating</b> Rasmlar, narx va qulayliklar — 10 daqiqa</span></li>
            <li><strong>2</strong><span><b>Tekshiruv</b> Jamoamiz 24 soat ichida qo‘ng‘iroq qiladi</span></li>
            <li><strong>3</strong><span><b>Bron va to‘lov</b> Mehmon oldindan to‘laydi, siz kalendarda ko‘rasiz</span></li>
            <li><strong>4</strong><span><b>Daromad</b> Mehmon kelgach pul kartangizga o‘tadi</span></li>
          </ol>
        </section>
      } @else {
        <ul class="host-stats">
          <li class="host-stat host-stat--dark">
            <span class="host-stat__label"><app-icon name="coins" [size]="16" /> Kutilayotgan daromad</span>
            <strong>{{ host.expected() | sum }}</strong>
            <span class="host-stat__sub">{{ host.upcoming().length }} ta kelayotgan bron</span>
          </li>
          <li class="host-stat">
            <span class="host-stat__label"><app-icon name="credit-card" [size]="16" /> Ishlab topilgan</span>
            <strong>{{ host.earned() | sum }}</strong>
            <span class="host-stat__sub">{{ pct }}% xizmat haqi ayirilgan</span>
          </li>
          <li class="host-stat">
            <span class="host-stat__label"><app-icon name="calendar" [size]="16" /> Bandlik, 30 kun</span>
            <strong>{{ occupancy() }}%</strong>
            <span class="host-stat__bar"><span [style.width.%]="occupancy()"></span></span>
          </li>
          <li class="host-stat">
            <span class="host-stat__label"><app-icon name="luggage" [size]="16" /> Keyingi mehmon</span>
            @if (next(); as n) {
              <strong>{{ n.booking.checkIn | range: n.booking.checkOut }}</strong>
              <span class="host-stat__sub">{{ n.guestName }} · {{ dachaName(n) }}</span>
            } @else {
              <strong>—</strong>
              <span class="host-stat__sub">Hozircha bron yo‘q</span>
            }
          </li>
        </ul>

        <div class="host-grid">
          <section aria-labelledby="ls-h">
            <div class="host-sec-head">
              <h2 class="section__title" id="ls-h">Dachalarim <span class="meta">{{ host.active() }} faol / {{ host.listings().length }}</span></h2>
            </div>
            <ul class="host-cards">
              @for (d of host.listings(); track d.id) {
                <li class="hcard">
                  <div class="hcard__media">
                    <img [src]="d.photos[0] | photo: 600" alt="" />
                    <span class="hcard__status" [class]="'hcard__status is-' + (d.status ?? 'review')">{{ status[d.status ?? 'review'] }}</span>
                    @if (upcomingCount(d); as c) { <span class="hcard__count">{{ c }} ta bron</span> }
                  </div>
                  <div class="hcard__body">
                    <p class="hcard__name">{{ d.name }}</p>
                    <p class="meta">{{ d.village }}, {{ regionName(d) }}</p>
                    <p class="hcard__line">
                      <span><strong>{{ d.pricePerNight | sum }}</strong><span class="meta"> / kecha</span></span>
                      @if (d.reviewsCount) {
                        <span class="hcard__rating"><app-icon name="star" [size]="14" class="filled star" /> {{ d.rating.toFixed(2) }}
                          <span class="meta">({{ d.reviewsCount }})</span></span>
                      }
                    </p>
                    @if (d.status === 'review') {
                      <p class="hcard__note"><app-icon name="clock" [size]="15" /> Jamoamiz 24 soat ichida qo‘ng‘iroq qilib, dachani ko‘rib chiqadi.</p>
                    }
                    @if (d.status === 'rejected') {
                      <p class="hcard__note hcard__note--bad"><app-icon name="info" [size]="15" />
                        <span><strong>Sabab:</strong> {{ d.rejectReason }}. Tuzatib saqlasangiz, qayta tekshiruvga yuboriladi.</span></p>
                    }
                    <div class="hcard__actions">
                      <a class="btn btn--primary btn--sm" [routerLink]="['/host', d.id, 'calendar']"><app-icon name="calendar" [size]="16" /> Kalendar</a>
                      <a class="btn btn--outline btn--sm" [routerLink]="['/host', d.id, 'edit']"><app-icon name="edit" [size]="16" /> Tahrirlash</a>
                    </div>
                    <div class="hcard__more">
                      @switch (d.status) {
                        @case ('review') {
                          @if (demo) {
                            <button type="button" class="link-btn" title="Demo: jamoa tekshiruvini taqlid qiladi" (click)="setStatus(d, 'published')">Demo: tasdiqlash</button>
                          }
                        }
                        @case ('published') {
                          <a class="link-btn" [routerLink]="['/dacha', d.id]">Saytda ko‘rish</a>
                          <button type="button" class="link-btn" (click)="setStatus(d, 'paused')">To‘xtatish</button>
                        }
                        @case ('paused') {
                          <button type="button" class="link-btn" (click)="setStatus(d, 'published')">Faollashtirish</button>
                        }
                      }
                      <button type="button" class="link-btn hcard__del" (click)="toRemove.set(d)">O‘chirish</button>
                    </div>
                  </div>
                </li>
              }
              <li>
                <a class="hcard hcard--add" routerLink="/host/new">
                  <span class="hcard__plus"><app-icon name="plus" [size]="24" /></span>
                  <strong>Yana dacha qo‘shish</strong>
                  <span class="meta">E’lon joylash bepul</span>
                </a>
              </li>
            </ul>
          </section>

          <section class="host-bookings" aria-labelledby="bk-h">
            <div class="host-sec-head">
              <h2 class="section__title" id="bk-h">Bronlar</h2>
              <div class="seg" role="tablist" aria-label="Bronlar">
                <button type="button" role="tab" [attr.aria-selected]="tab() === 'upcoming'" [class.is-active]="tab() === 'upcoming'" (click)="tab.set('upcoming')">
                  Kelayotgan <span>{{ host.upcoming().length }}</span></button>
                <button type="button" role="tab" [attr.aria-selected]="tab() === 'past'" [class.is-active]="tab() === 'past'" (click)="tab.set('past')">
                  O‘tgan <span>{{ host.past().length }}</span></button>
              </div>
            </div>
            @if (shown().length) {
              <ul class="host-list">
                @for (b of shown(); track b.booking.id) {
                  <ng-container *ngTemplateOutlet="row; context: { $implicit: b }" />
                }
              </ul>
            } @else {
              <div class="host-empty">
                <app-icon name="luggage" [size]="24" />
                <p>{{ tab() === 'upcoming' ? 'Kelayotgan bron yo‘q. E’lon faol bo‘lsa, mehmonlar bron qilishi bilan shu yerda ko‘rinadi.' : 'Hali o‘tgan bron yo‘q.' }}</p>
              </div>
            }
          </section>
        </div>
      }
    </main>

    <ng-template #row let-b>
      <li class="hb">
        <div class="hb__date">
          <span>{{ day(b.booking.checkIn) }}</span>
          <small>{{ mon(b.booking.checkIn) }}</small>
        </div>
        <div class="hb__body">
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
        @if (b.booking.prize; as p) {
          @if (p.kind === 'item' && p.status !== 'cancelled') {
            <p class="hb-prize" [class.is-done]="p.status === 'delivered'">
              <span class="hb-prize__icon" aria-hidden="true">{{ p.emoji }}</span>
              <span>
                <strong>Mehmonga sovg‘a: {{ p.title }}</strong><br />
                @if (p.status === 'won') {
                  <small>Mehmon barabanda yutdi. Kelganida bering — {{ p.cost | sum }} to‘lovingizga qo‘shiladi</small>
                } @else {
                  <small>Topshirildi · {{ p.cost | sum }} to‘lovingizga qo‘shildi</small>
                }
              </span>
            </p>
          }
        }
        <div class="hb__actions">
          @if (b.guestPhone) {
            <a class="chip chip--sm" [href]="'tel:' + b.guestPhone"><app-icon name="phone" [size]="16" /> {{ phone(b.guestPhone) }}</a>
          }
          @if (!b.arrived) {
            <button type="button" class="chip chip--sm" (click)="arrive(b)"><app-icon name="check" [size]="16" /> Mehmon keldi</button>
            <button type="button" class="chip chip--sm" (click)="askCancel(b)">Bekor qilish</button>
          }
        </div>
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
    .hostd__eyebrow { margin: 0 0 4px; font-size: 13px; font-weight: 500; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; }
    .hostd__add { display: inline-flex; align-items: center; gap: 8px; }

    .host-hero { background: var(--surface); border-radius: var(--r-card); padding: 28px 22px; margin-top: 18px; display: grid; gap: 28px; }
    .host-hero__text { display: flex; flex-direction: column; align-items: flex-start; gap: 12px; }
    .host-hero .h2, .host-hero p { margin: 0; }
    .host-hero__icon { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 50%; background: #ffd21f; color: #141414; }
    .host-hero__list { display: flex; flex-direction: column; gap: 10px; margin: 6px 0 10px; }
    .host-hero__list li { display: flex; gap: 10px; align-items: flex-start; }
    .host-hero__steps { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; align-content: center; }
    .host-hero__steps li { display: flex; gap: 14px; align-items: flex-start; padding: 16px; border-radius: 20px; background: var(--soft); }
    .host-hero__steps strong { display: grid; place-items: center; flex: none; width: 32px; height: 32px; border-radius: 50%; background: #141414; color: #ffd21f; }
    .host-hero__steps span { display: flex; flex-direction: column; gap: 2px; color: var(--muted); font-size: 14px; }
    .host-hero__steps b { color: var(--text); font-weight: 500; font-size: 15px; }

    .host-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 20px 0 8px; }
    .host-stat { background: var(--surface); border-radius: var(--r-card); padding: 16px 18px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .host-stat__label { display: inline-flex; align-items: center; gap: 6px; font-size: 13px; color: var(--muted); }
    .host-stat strong { font-size: 18px; font-weight: 600; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .host-stat__sub { font-size: 13px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .host-stat--dark { background: #141414; color: #fff; grid-column: 1 / -1; }
    .host-stat--dark strong { font-size: 24px; }
    .host-stat:last-child { grid-column: 1 / -1; }
    .host-stat--dark strong { color: #ffd21f; }
    .host-stat--dark .host-stat__label, .host-stat--dark .host-stat__sub { color: rgb(255 255 255 / 0.65); }
    .host-stat__bar { height: 6px; border-radius: 99px; background: var(--border); overflow: hidden; margin-top: 4px; }
    .host-stat__bar span { display: block; height: 100%; background: #ffd21f; border-radius: inherit; }

    .host-grid { display: grid; gap: 8px; }
    .host-grid > section { margin-top: 18px; min-width: 0; }
    .host-bookings { order: -1; }
    .host-sec-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 14px; flex-wrap: wrap; }
    .host-sec-head .section__title { margin: 0; display: flex; align-items: baseline; gap: 10px; }

    .host-cards { list-style: none; margin: 0; padding: 0; display: grid; gap: 14px; }
    .hcard { display: flex; flex-direction: column; background: var(--surface); border-radius: var(--r-card); overflow: hidden; height: 100%; }
    .hcard__media { position: relative; aspect-ratio: 16 / 10; background: var(--soft); }
    .hcard__media img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .hcard__status { position: absolute; top: 12px; left: 12px; padding: 4px 12px; border-radius: 99px; font-size: 13px; font-weight: 500;
      background: #fff; color: #141414; }
    .hcard__status.is-published { background: #ffd21f; }
    .hcard__status.is-rejected { background: #fdecea; color: #b3261e; }
    .hcard__status.is-paused { background: #e7e7ea; }
    .hcard__count { position: absolute; top: 12px; right: 12px; padding: 4px 12px; border-radius: 99px; font-size: 13px; background: #141414; color: #fff; }
    .hcard__body { display: flex; flex-direction: column; gap: 6px; padding: 14px 16px 16px; flex: 1; }
    .hcard__body p { margin: 0; }
    .hcard__name { font-weight: 500; font-size: 17px; }
    .hcard__line { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
    .hcard__line strong { font-weight: 600; }
    .hcard__rating { display: inline-flex; align-items: center; gap: 4px; font-weight: 500; }
    .hcard__note { display: flex; gap: 8px; align-items: flex-start; background: var(--soft); border-radius: 14px; padding: 10px 12px; font-size: 13.5px; }
    .hcard__note app-icon { flex: none; margin-top: 2px; }
    .hcard__note strong { font-weight: 500; }
    .hcard__note--bad { background: #fdecea; }
    .hcard__actions { display: flex; gap: 8px; margin-top: auto; padding-top: 8px; }
    .hcard__actions .btn { flex: 1; display: inline-flex; align-items: center; justify-content: center; gap: 6px; }
    .hcard__more { display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 13.5px; }
    .hcard__more .link-btn { color: var(--muted); }
    .hcard__more .hcard__del { margin-left: auto; }
    .hcard--add { align-items: center; justify-content: center; gap: 8px; min-height: 220px; border: 1.5px dashed var(--border); background: transparent;
      color: var(--text); text-align: center; transition: border-color 0.15s, background 0.15s; }
    .hcard--add:hover { border-color: var(--text); background: var(--surface); }
    .hcard__plus { display: grid; place-items: center; width: 52px; height: 52px; border-radius: 50%; background: #ffd21f; color: #141414; }
    .hcard--add strong { font-weight: 500; }

    .seg { display: inline-flex; padding: 4px; border-radius: 99px; background: var(--surface); border: 1px solid var(--border); }
    .seg button { border: 0; background: none; font: inherit; font-size: 14px; padding: 7px 14px; border-radius: 99px; color: var(--muted); cursor: pointer;
      display: inline-flex; gap: 6px; align-items: center; }
    .seg button span { font-size: 12px; padding: 0 7px; border-radius: 99px; background: var(--soft); color: var(--text); }
    .seg button.is-active { background: #141414; color: #fff; }
    .seg button.is-active span { background: #ffd21f; color: #141414; }

    .host-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
    .hb { background: var(--surface); border-radius: var(--r-card); padding: 14px; display: flex; gap: 14px; }
    .hb__date { flex: none; width: 54px; height: 60px; border-radius: 16px; background: var(--soft); display: flex; flex-direction: column;
      align-items: center; justify-content: center; line-height: 1.1; }
    .hb__date span { font-size: 20px; font-weight: 600; }
    .hb__date small { font-size: 12px; color: var(--muted); }
    .hb__body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 8px; }
    .hb p { margin: 0; }
    .hb__top { display: flex; align-items: center; gap: 10px; }
    .hb__top .avatar-sm { display: none; }
    .hb__main { flex: 1; min-width: 0; }
    .listing__name { font-weight: 500; }
    .hb__money strong { font-weight: 600; }
    .hb__actions { display: flex; flex-wrap: wrap; gap: 6px; }
    .hd-warn { margin: 0; color: var(--muted); }
    .hd-area { height: auto; min-height: 96px; padding: 12px 18px; border-radius: 22px; resize: vertical; line-height: 1.45; }
    .host-empty { background: var(--surface); border-radius: var(--r-card); padding: 28px 20px; margin: 0; display: flex; flex-direction: column;
      align-items: center; gap: 10px; text-align: center; color: var(--muted); }
    .host-empty p { margin: 0; max-width: 320px; }
    .btn--sm { height: 38px; padding: 0 16px; font-size: 14px; }

    @media (min-width: 720px) {
      .host-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .host-hero { grid-template-columns: 1.1fr 1fr; padding: 40px; }
    }
    @media (min-width: 960px) {
      .host-stats { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; margin-top: 26px; }
      .host-stat { padding: 20px 22px; }
      .host-stat--dark, .host-stat:last-child { grid-column: auto; }
      .host-stat strong { font-size: 24px; }
    }
    @media (min-width: 1180px) {
      .host-grid { grid-template-columns: minmax(0, 1.7fr) minmax(360px, 1fr); gap: 32px; align-items: start; }
      .host-bookings { position: sticky; top: 96px; order: 0; }
    }
    @media (min-width: 1500px) {
      .host-cards { grid-template-columns: repeat(3, minmax(0, 1fr)); }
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
  protected tab = signal<'upcoming' | 'past'>('upcoming');
  protected shown = computed(() => (this.tab() === 'upcoming' ? this.host.upcoming() : [...this.host.past()].reverse()));
  protected next = computed(() => this.host.upcoming().find((b) => b.booking.checkIn >= todayIso()) ?? this.host.upcoming()[0] ?? null);
  /** Booked nights over the next 30 days, across published listings. */
  protected occupancy = computed(() => {
    const live = this.host.listings().filter((d) => d.status === 'published').map((d) => d.id);
    if (!live.length) return 0;
    const from = todayIso();
    const to = addDays(from, 30);
    let nights = 0;
    for (const { booking: b } of this.host.bookings()) {
      if (!live.includes(b.dachaId)) continue;
      for (let d = b.checkIn; d < b.checkOut; d = addDays(d, 1)) if (d >= from && d < to) nights++;
    }
    return Math.min(100, Math.round((nights / (live.length * 30)) * 100));
  });
  upcomingCount(d: Dacha) {
    return this.host.upcoming().filter((b) => b.booking.dachaId === d.id).length;
  }
  day(iso: string) {
    return Number(iso.slice(8, 10));
  }
  mon(iso: string) {
    return ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'][Number(iso.slice(5, 7)) - 1];
  }
  private names = computed(() => new Map(this.host.listings().map((d) => [d.id, d.name])));

  regionName(d: Dacha) {
    return REGION_NAMES[d.region];
  }

  dachaName(b: HostBooking) {
    return this.names().get(b.booking.dachaId) ?? '';
  }

  payout(b: HostBooking) {
    return hostShareOf(b);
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

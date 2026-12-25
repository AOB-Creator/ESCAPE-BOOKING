import { guestTypeLabel } from '../../core/guest-types';
import { ChangeDetectionStrategy, Component, computed, inject, output } from '@angular/core';
import { REGION_NAMES } from '../../core/data/mock-data';
import { Dacha } from '../../core/models';
import { AuthStore } from '../../core/state/auth.store';
import { COMMISSION, HostStore, hostShareOf } from '../../core/state/host.store';
import { addDays, formatLongDate, toIso, todayIso } from '../../core/util/format';
import { Icon, IconName } from '../../shared/icon';
import { PhotoPipe, RangePipe, SumPipe } from '../../shared/pipes';

export type HostTab = 'overview' | 'listings' | 'bookings' | 'calendar' | 'earnings';

const MON = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const STATUS: Record<string, string> = { review: 'Tekshiruvda', published: 'Faol', paused: 'To‘xtatilgan', rejected: 'Rad etilgan' };

interface Task {
  icon: IconName;
  tone: 'hot' | 'warn' | 'info';
  title: string;
  sub: string;
  tab: HostTab;
}

/** Host cabinet landing: money, what needs doing, next guests, listings at a glance. */
@Component({
  selector: 'app-host-overview',
  imports: [Icon, SumPipe, RangePipe, PhotoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (host.terms().founderUntil; as until) {
      <aside class="ov-founder">
        <span class="ov-founder__icon"><app-icon name="gift" [size]="20" /></span>
        <p><b>Siz — asoschi uy egasisiz.</b> {{ longDate(until) }} gacha har bir brondan xizmat haqi atigi {{ host.pct() }}%, keyin {{ basePct }}%. Bron qilingan paytdagi stavka o‘zgarmaydi.</p>
      </aside>
    }
    <ul class="ov-kpis">
      <li class="kpi kpi--dark">
        <span class="kpi__icon"><app-icon name="coins" [size]="18" /></span>
        <span class="kpi__label">Kutilayotgan daromad</span>
        <strong class="kpi__value">{{ host.expected() | sum }}</strong>
        <span class="kpi__sub">{{ host.upcoming().length }} ta kelayotgan bron</span>
      </li>
      <li class="kpi">
        <span class="kpi__icon kpi__icon--green"><app-icon name="credit-card" [size]="18" /></span>
        <span class="kpi__label">Ishlab topilgan</span>
        <strong class="kpi__value">{{ host.earned() | sum }}</strong>
        <span class="kpi__sub">{{ host.past().length }} ta yakunlangan bron</span>
      </li>
      <li class="kpi">
        <span class="kpi__icon kpi__icon--yellow"><app-icon name="calendar" [size]="18" /></span>
        <span class="kpi__label">Bandlik, 30 kun</span>
        <strong class="kpi__value">{{ host.occupancy() }}%</strong>
        <span class="kpi__bar"><i [style.width.%]="host.occupancy()"></i></span>
      </li>
      <li class="kpi">
        <span class="kpi__icon kpi__icon--blue"><app-icon name="star" [size]="18" /></span>
        <span class="kpi__label">O‘rtacha reyting</span>
        <strong class="kpi__value">{{ rating() ? rating()!.toFixed(2) : '—' }}</strong>
        <span class="kpi__sub">{{ reviews() }} ta sharh</span>
      </li>
    </ul>

    <div class="ov-row">
      <section class="card" aria-labelledby="hov-todo">
        <div class="card__head">
          <h3 class="card__title" id="hov-todo">Bugungi ishlar</h3>
          @if (tasks().length) { <span class="todo-n">{{ tasks().length }}</span> }
        </div>
        @if (tasks().length) {
          <ul class="tasks">
            @for (t of tasks(); track t.title) {
              <li>
                <button type="button" class="task" [class]="'task task--' + t.tone" (click)="go.emit(t.tab)">
                  <span class="task__icon"><app-icon [name]="t.icon" [size]="18" /></span>
                  <span class="task__text"><b>{{ t.title }}</b><span>{{ t.sub }}</span></span>
                  <app-icon name="chevron-right" [size]="18" />
                </button>
              </li>
            }
          </ul>
        } @else {
          <div class="calm"><span><app-icon name="check" [size]="20" [stroke]="2.4" /></span>
            <p><b>Hammasi joyida</b>Bugun qiladigan ish yo‘q. Yangi bron kelsa, shu yerda ko‘rinadi.</p></div>
        }
      </section>

      <section class="card" aria-labelledby="hov-next">
        <div class="card__head">
          <h3 class="card__title" id="hov-next">Yaqin mehmonlar</h3>
          <button type="button" class="link" (click)="go.emit('bookings')">Barchasi <app-icon name="chevron-right" [size]="16" /></button>
        </div>
        @if (soon().length) {
          <ul class="guests">
            @for (b of soon(); track b.booking.id) {
              <li class="guest">
                <span class="guest__date"><strong>{{ day(b.booking.checkIn) }}</strong><span>{{ mon(b.booking.checkIn) }}</span></span>
                <span class="guest__main">
                  <b>{{ b.guestName }}</b>
                  <span>{{ host.nameOf(b) }} · {{ b.booking.checkIn | range: b.booking.checkOut }} · {{ b.booking.guests }} kishi@if (b.booking.guestType) { · {{ typeLabel(b.booking.guestType) }} }</span>
                </span>
                <span class="guest__sum">{{ share(b) | sum }}</span>
              </li>
            }
          </ul>
        } @else {
          <p class="none">Kelayotgan mehmon yo‘q. E’lon faol bo‘lsa, bronlar shu yerda ko‘rinadi.</p>
        }
      </section>
    </div>

    <section class="card" aria-labelledby="hov-ls">
      <div class="card__head">
        <h3 class="card__title" id="hov-ls">Dachalarim</h3>
        <button type="button" class="link" (click)="go.emit('listings')">Boshqarish <app-icon name="chevron-right" [size]="16" /></button>
      </div>
      <ul class="ls">
        @for (d of host.listings(); track d.id) {
          <li class="ls__row">
            <img [src]="d.photos[0] | photo: 160" alt="" />
            <span class="ls__main">
              <b>{{ d.name }}</b>
              <span>{{ d.village }}, {{ region(d) }} · {{ d.pricePerNight | sum }} / kecha</span>
            </span>
            <span class="ls__meta">
              @if (d.reviewsCount) { <span class="ls__rate">★ {{ d.rating.toFixed(1) }}</span> }
              <span>{{ bookingsOf(d) }} bron</span>
            </span>
            <span class="st" [class]="'st st--' + (d.status ?? 'review')">{{ status[d.status ?? 'review'] }}</span>
          </li>
        }
      </ul>
    </section>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 16px; }
    .ov-founder { display: flex; gap: 12px; align-items: flex-start; margin: 0 0 14px; padding: 12px 14px; border-radius: 14px; background: var(--deal-soft); border: 1px solid color-mix(in srgb, var(--deal) 55%, transparent); }
    .ov-founder p { margin: 0; font-size: 14px; line-height: 1.45; }
    .ov-founder__icon { flex: none; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 10px; background: var(--deal); color: #3a2c00; }
    .ov-kpis { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .kpi { background: var(--surface); border-radius: 22px; padding: 16px 18px; display: flex; flex-direction: column; gap: 4px; min-width: 0; }
    .kpi--dark { background: #141414; color: #fff; }
    .kpi--dark, .kpi:last-child { grid-column: 1 / -1; }
    .kpi__icon { width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; background: var(--soft); margin-bottom: 8px; }
    .kpi--dark .kpi__icon { background: rgb(255 255 255 / 0.12); color: #ffd21f; }
    .kpi__icon--green { background: #dcf5e3; color: #137a3a; }
    .kpi__icon--yellow { background: #fff4c2; color: #6b5300; }
    .kpi__icon--blue { background: #e3edff; color: #2456c7; }
    .kpi__label { font-size: 13px; color: var(--muted); }
    .kpi--dark .kpi__label, .kpi--dark .kpi__sub { color: rgb(255 255 255 / 0.65); }
    .kpi__value { font-size: 18px; font-weight: 650; letter-spacing: -0.02em; white-space: nowrap; }
    .kpi--dark .kpi__value { color: #ffd21f; font-size: 24px; }
    .kpi__sub { font-size: 12.5px; color: var(--muted); }
    .kpi__bar { height: 6px; border-radius: 99px; background: var(--soft); overflow: hidden; margin-top: 6px; }
    .kpi__bar i { display: block; height: 100%; background: #ffd21f; border-radius: inherit; }

    .ov-row { display: grid; gap: 16px; }
    .card { background: var(--surface); border-radius: 22px; padding: 18px 20px; min-width: 0; }
    .card__head { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 12px; }
    .card__title { margin: 0; font-size: 16px; font-weight: 600; }
    .todo-n { min-width: 24px; height: 24px; padding: 0 8px; border-radius: 99px; background: #ffd21f; display: grid; place-items: center; font-size: 12.5px; font-weight: 700; }
    .link { border: 0; background: none; font: inherit; font-size: 14px; display: inline-flex; align-items: center; gap: 2px; cursor: pointer; color: var(--text); }
    .none { margin: 0; color: var(--muted); font-size: 14px; padding: 12px 0; }

    .tasks { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
    .task { width: 100%; display: flex; align-items: center; gap: 12px; padding: 12px 14px; border: 0; border-radius: 16px; background: var(--soft);
      font: inherit; text-align: left; cursor: pointer; color: var(--text); }
    .task:hover { background: #ececef; }
    .task__icon { width: 36px; height: 36px; flex: none; border-radius: 12px; display: grid; place-items: center; background: #fff; }
    .task--hot .task__icon { background: #ffd21f; }
    .task--warn .task__icon { background: #fdecea; color: #b3261e; }
    .task__text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
    .task__text b { font-weight: 600; font-size: 14.5px; }
    .task__text span { font-size: 13px; color: var(--muted); }
    .calm { display: flex; gap: 12px; align-items: flex-start; padding: 6px 0; }
    .calm > span { width: 36px; height: 36px; flex: none; border-radius: 50%; display: grid; place-items: center; background: #1f9d55; color: #fff; }
    .calm p { margin: 0; display: flex; flex-direction: column; gap: 2px; font-size: 13.5px; color: var(--muted); }
    .calm b { color: var(--text); font-size: 15px; }

    .guests, .ls { list-style: none; margin: 0; padding: 0; }
    .guest { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--border); }
    .guest:first-child { border-top: 0; padding-top: 0; }
    .guest__date { width: 46px; height: 46px; flex: none; border-radius: 14px; background: var(--soft); display: flex; flex-direction: column; align-items: center;
      justify-content: center; line-height: 1.05; }
    .guest__date strong { font-size: 16px; font-weight: 650; }
    .guest__date span { font-size: 11px; color: var(--muted); }
    .guest__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .guest__main b { font-weight: 600; font-size: 14.5px; }
    .guest__main span { font-size: 13px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .guest__sum { font-weight: 600; font-size: 14px; white-space: nowrap; }

    .ls__row { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--border); }
    .ls__row:first-child { border-top: 0; padding-top: 0; }
    .ls__row img { width: 56px; height: 44px; border-radius: 12px; object-fit: cover; flex: none; }
    .ls__main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .ls__main b { font-weight: 600; font-size: 14.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ls__main span { font-size: 13px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ls__meta { display: none; gap: 14px; font-size: 13px; color: var(--muted); white-space: nowrap; }
    .ls__rate { color: var(--text); font-weight: 600; }
    .st { flex: none; padding: 4px 10px; border-radius: 99px; font-size: 12.5px; font-weight: 500; background: var(--soft); white-space: nowrap; }
    .st--published { background: #ffd21f; }
    .st--rejected { background: #fdecea; color: #b3261e; }

    @media (min-width: 760px) {
      .ls__meta { display: flex; }
    }
    @media (min-width: 960px) {
      .ov-kpis { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
      .kpi { padding: 20px 22px; }
      .kpi--dark, .kpi:last-child { grid-column: auto; }
      .kpi__value { font-size: 22px; overflow: hidden; text-overflow: ellipsis; }
      .ov-row { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); }
    }
  `,
})
export class HostOverview {
  protected typeLabel = guestTypeLabel;
  protected readonly basePct = COMMISSION * 100;
  protected longDate = (iso: string) => formatLongDate(toIso(new Date(iso)));
  protected host = inject(HostStore);
  protected auth = inject(AuthStore);
  readonly go = output<HostTab>();
  protected readonly status = STATUS;

  protected soon = computed(() => [...this.host.upcoming()].sort((a, b) => a.booking.checkIn.localeCompare(b.booking.checkIn)).slice(0, 4));

  protected rating = computed(() => {
    const rated = this.host.listings().filter((d) => d.reviewsCount);
    const n = rated.reduce((s, d) => s + d.reviewsCount, 0);
    return n ? rated.reduce((s, d) => s + d.rating * d.reviewsCount, 0) / n : null;
  });
  protected reviews = computed(() => this.host.listings().reduce((s, d) => s + (d.reviewsCount ?? 0), 0));

  protected tasks = computed<Task[]>(() => {
    const today = todayIso();
    const tomorrow = addDays(today, 1);
    const up = this.host.upcoming();
    const out: Task[] = [];
    const confirm = up.filter((b) => b.booking.checkIn <= today);
    if (confirm.length)
      out.push({ icon: 'check', tone: 'hot', title: `${confirm.length} ta mehmon kelganini tasdiqlang`, sub: 'Tasdiqlaganingizdan keyin pul kartangizga o‘tkaziladi', tab: 'bookings' });
    const arriving = up.filter((b) => b.booking.checkIn === tomorrow);
    if (arriving.length)
      out.push({ icon: 'luggage', tone: 'info', title: `Ertaga ${arriving.length} ta mehmon keladi`, sub: 'Dacha tayyorligini tekshiring', tab: 'bookings' });
    const gifts = up.filter((b) => b.booking.prize?.kind === 'item' && b.booking.prize.status === 'won');
    if (gifts.length)
      out.push({ icon: 'star', tone: 'info', title: `${gifts.length} ta sovg‘ani topshirish kerak`, sub: 'Mehmonlar barabanda yutgan, narxi to‘lovingizga qo‘shiladi', tab: 'bookings' });
    const rejected = this.host.listings().filter((d) => d.status === 'rejected');
    if (rejected.length)
      out.push({ icon: 'info', tone: 'warn', title: `${rejected.length} ta e’lon rad etildi`, sub: 'Sababini o‘qing va tuzatib qayta yuboring', tab: 'listings' });
    const review = this.host.listings().filter((d) => d.status === 'review');
    if (review.length)
      out.push({ icon: 'clock', tone: 'info', title: `${review.length} ta e’lon tekshiruvda`, sub: 'Jamoamiz 24 soat ichida qo‘ng‘iroq qiladi', tab: 'listings' });
    if (this.host.active() && this.host.occupancy() < 40)
      out.push({ icon: 'percent', tone: 'info', title: 'Bo‘sh kunlar ko‘p', sub: 'Kalendarda chegirma qo‘ysangiz, bosh sahifada ko‘rinasiz', tab: 'calendar' });
    return out;
  });

  bookingsOf(d: Dacha) {
    return this.host.bookings().filter((b) => b.booking.dachaId === d.id).length;
  }

  share = hostShareOf;

  region(d: Dacha) {
    return REGION_NAMES[d.region];
  }

  day(iso: string) {
    return Number(iso.slice(8, 10));
  }

  mon(iso: string) {
    return MON[Number(iso.slice(5, 7)) - 1];
  }
}

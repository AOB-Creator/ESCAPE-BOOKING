import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { AdminStats, ListingStatus } from '../../core/models';
import { COMMISSION } from '../../core/pricing';
import { PRIZES } from '../../core/prize-wheel';
import { AdminStore, AdminTab } from '../../core/state/admin.store';
import { addDays, todayIso } from '../../core/util/format';
import { Icon, IconName } from '../../shared/icon';
import { NumPipe, RangePipe, SumPipe } from '../../shared/pipes';

const STATUS_LABEL: Record<string, string> = {
  awaiting_payment: 'To‘lov kutilmoqda',
  pending: 'Kutilmoqda',
  completed: 'Yakunlangan',
  expired: 'To‘lanmagan',
  cancelled: 'Bekor qilingan',
};

const LISTING_PARTS: { id: ListingStatus; label: string; color: string }[] = [
  { id: 'published', label: 'Faol', color: '#141414' },
  { id: 'review', label: 'Tekshiruvda', color: '#ffd21f' },
  { id: 'paused', label: 'To‘xtatilgan', color: '#c9c9c9' },
  { id: 'rejected', label: 'Rad etilgan', color: '#e5372b' },
];

interface Task {
  icon: IconName;
  title: string;
  sub: string;
  tone: 'hot' | 'warn' | 'info';
  tab: AdminTab;
}

/** Admin landing: the numbers that matter and what needs doing today. */
@Component({
  selector: 'app-admin-overview',
  imports: [Icon, SumPipe, NumPipe, RangePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (store.stats(); as s) {
      <ul class="ov-kpis" aria-label="Asosiy ko‘rsatkichlar">
        <li class="kpi kpi--dark">
          <span class="kpi__icon"><app-icon name="coins" [size]="18" /></span>
          <span class="kpi__label">Aylanma</span>
          <strong class="kpi__value">{{ s.turnover | sum }}</strong>
          <span class="kpi__sub">Xizmat haqi {{ pct }}%: <b>{{ s.commission | sum }}</b></span>
        </li>
        <li class="kpi">
          <span class="kpi__icon kpi__icon--yellow"><app-icon name="luggage" [size]="18" /></span>
          <span class="kpi__label">Bronlar</span>
          <strong class="kpi__value">{{ s.bookings | num }}</strong>
          <span class="kpi__sub"><b>{{ s.upcoming }}</b> tasi oldinda · o‘rtacha chek {{ avgCheck(s) | sum }}</span>
        </li>
        <li class="kpi">
          <span class="kpi__icon kpi__icon--green"><app-icon name="credit-card" [size]="18" /></span>
          <span class="kpi__label">Uy egalariga</span>
          <strong class="kpi__value">{{ (s.payoutReleased ?? 0) + (s.payoutHeld ?? 0) | sum }}</strong>
          <span class="kpi__bar" role="img" [attr.aria-label]="paidPct(s) + '% o‘tkazildi'"><i [style.width.%]="paidPct(s)"></i></span>
          <span class="kpi__sub"><b>{{ s.payoutReleased ?? 0 | sum }}</b> o‘tkazildi · {{ s.payoutHeld ?? 0 | sum }} kutilmoqda</span>
        </li>
        <li class="kpi">
          <span class="kpi__icon kpi__icon--blue"><app-icon name="users" [size]="18" /></span>
          <span class="kpi__label">Foydalanuvchilar</span>
          <strong class="kpi__value">{{ s.users | num }}</strong>
          <span class="kpi__sub"><b>{{ s.listings.published }}</b> ta faol dacha</span>
        </li>
      </ul>

      <div class="ov-row">
        <section class="ov-card ov-tasks" aria-labelledby="ov-tasks-h">
          <header class="ov-card__head">
            <h2 class="ov-card__title" id="ov-tasks-h">Diqqat talab qiladi</h2>
            @if (tasks().length) { <span class="ov-pill ov-pill--hot">{{ tasks().length }}</span> }
          </header>
          @if (tasks().length) {
            <ul class="ov-tasks__list">
              @for (t of tasks(); track t.title) {
                <li>
                  <button type="button" class="task" [class]="'task task--' + t.tone" (click)="store.load(t.tab)">
                    <span class="task__icon"><app-icon [name]="t.icon" [size]="18" /></span>
                    <span class="task__text"><strong>{{ t.title }}</strong><span>{{ t.sub }}</span></span>
                    <app-icon name="chevron-right" [size]="18" />
                  </button>
                </li>
              }
            </ul>
          } @else {
            <div class="ov-calm">
              <span class="ov-calm__icon"><app-icon name="check" [size]="22" [stroke]="2.2" /></span>
              <p><strong>Hammasi joyida</strong><br /><span>Tekshiruv navbati bo‘sh, to‘lovlarda xato yo‘q.</span></p>
            </div>
          }
        </section>

        <section class="ov-card" aria-labelledby="ov-list-h">
          <header class="ov-card__head">
            <h2 class="ov-card__title" id="ov-list-h">E’lonlar</h2>
            <span class="ov-muted">{{ listingTotal(s) }} ta</span>
          </header>
          <div class="stack-bar" role="img" [attr.aria-label]="listingAria(s)">
            @for (p of parts; track p.id) {
              @if (s.listings[p.id]) { <i [style.flex-grow]="s.listings[p.id]" [style.background]="p.color"></i> }
            }
          </div>
          <ul class="legend">
            @for (p of parts; track p.id) {
              <li>
                <button type="button" (click)="store.load(p.id)">
                  <span class="legend__dot" [style.background]="p.color"></span>
                  <span class="legend__label">{{ p.label }}</span>
                  <strong>{{ s.listings[p.id] }}</strong>
                </button>
              </li>
            }
          </ul>
        </section>

        @if (s.prizes; as w) {
          <section class="ov-card ov-wheel" aria-labelledby="ov-wheel-h">
            <header class="ov-card__head">
              <h2 class="ov-card__title" id="ov-wheel-h"><span aria-hidden="true">🎡</span> Omad barabani</h2>
              <span class="ov-muted">shu oy</span>
            </header>
            <div class="ov-wheel__nums">
              <div><strong>{{ w.spins | num }}</strong><span>aylantirish</span></div>
              <div><strong>{{ w.won | num }}</strong><span>yutuq</span></div>
              <div><strong>{{ w.spins ? round((w.won / w.spins) * 100) : 0 }}%</strong><span>omad</span></div>
            </div>
            <div class="ov-wheel__pool">
              <div class="ov-wheel__pool-row"><span>Fonddan</span><strong>{{ w.cost | sum }} <span class="ov-muted">/ {{ w.pool | sum }}</span></strong></div>
              <span class="kpi__bar kpi__bar--red" role="img" [attr.aria-label]="poolPct(w.cost, w.pool) + '%'"><i [style.width.%]="poolPct(w.cost, w.pool)"></i></span>
            </div>
            @if (topPrizes(w.byPrize).length) {
              <ul class="ov-wheel__prizes">
                @for (p of topPrizes(w.byPrize); track p.id) {
                  <li><span aria-hidden="true">{{ p.emoji }}</span> {{ p.short }} <b>{{ p.n }}</b></li>
                }
              </ul>
            } @else {
              <p class="ov-muted ov-wheel__empty">Bu oy hali sovg‘a yutilmadi.</p>
            }
          </section>
        }
      </div>

      <section class="ov-card ov-recent" aria-labelledby="ov-recent-h">
        <header class="ov-card__head">
          <h2 class="ov-card__title" id="ov-recent-h">So‘nggi bronlar</h2>
          <button type="button" class="ov-link" (click)="store.load('bookings')">Barchasi <app-icon name="chevron-right" [size]="16" /></button>
        </header>
        @if (recent().length) {
          <ul class="ov-recent__list">
            @for (b of recent(); track b.booking.id) {
              <li class="rb">
                <span class="rb__date"><strong>{{ day(b.booking.checkIn) }}</strong><span>{{ mon(b.booking.checkIn) }}</span></span>
                <span class="rb__main">
                  <strong>{{ b.dachaName }}</strong>
                  <span>{{ b.guestName }} · {{ b.booking.checkIn | range: b.booking.checkOut }} · {{ b.booking.guests }} mehmon</span>
                </span>
                <span class="rb__sum">{{ b.booking.subtotal | sum }}</span>
                <span class="st" [class]="'st st--' + b.booking.status">{{ status[b.booking.status] }}</span>
              </li>
            }
          </ul>
        } @else {
          <p class="ov-muted ov-recent__empty">Hali bron yo‘q. Birinchi bron tushishi bilan shu yerda ko‘rinadi.</p>
        }
      </section>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 16px; }
    p { margin: 0; }
    .ov-muted { color: var(--muted); font-size: 13px; font-weight: 400; }

    .ov-kpis { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; }
    .kpi { background: var(--surface); border-radius: 22px; padding: 18px; display: flex; flex-direction: column; gap: 6px; min-width: 0;
      box-shadow: 0 1px 2px rgb(0 0 0 / 0.03); }
    .kpi__icon { width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; background: var(--soft); margin-bottom: 4px; }
    .kpi__icon--yellow { background: #fff4c2; }
    .kpi__icon--green { background: #dcf5e3; color: #137a3a; }
    .kpi__icon--blue { background: #e3ecff; color: #2453c7; }
    .kpi__label { font-size: 13px; color: var(--muted); }
    .kpi__value { font-size: 17px; font-weight: 650; letter-spacing: -0.02em; white-space: nowrap; }
    .kpi__sub { font-size: 12.5px; color: var(--muted); }
    .kpi__sub b { color: var(--text); font-weight: 600; }
    .kpi__bar { display: block; height: 6px; border-radius: 99px; background: var(--soft); overflow: hidden; }
    .kpi__bar i { display: block; height: 100%; border-radius: inherit; background: #1f9d55; }
    .kpi__bar--red i { background: #e5372b; }
    .kpi--dark { background: #141414; color: #fff; }
    .kpi--dark .kpi__icon { background: rgb(255 255 255 / 0.12); color: #ffd21f; }
    .kpi--dark, .kpi:last-child { grid-column: 1 / -1; }
    .kpi--dark .kpi__value { color: #ffd21f; font-size: 24px; }
    .kpi--dark .kpi__label, .kpi--dark .kpi__sub { color: rgb(255 255 255 / 0.65); }
    .kpi--dark .kpi__sub b { color: #fff; }

    .ov-row { display: grid; gap: 16px; }
    .ov-card { background: var(--surface); border-radius: 22px; padding: 18px 20px; display: flex; flex-direction: column; gap: 14px; min-width: 0; }
    .ov-card__head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
    .ov-card__title { margin: 0; font-size: 16.5px; font-weight: 600; display: inline-flex; align-items: center; gap: 8px; }
    .ov-pill { min-width: 24px; height: 24px; padding: 0 8px; border-radius: 99px; display: inline-grid; place-items: center; font-size: 12.5px; font-weight: 700; }
    .ov-pill--hot { background: #ffd21f; }
    .ov-link { display: inline-flex; align-items: center; gap: 2px; border: 0; background: none; padding: 0; font: inherit; font-size: 14px; font-weight: 500; cursor: pointer; color: var(--text); }
    .ov-link:hover { text-decoration: underline; }

    .ov-tasks__list { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
    .task { width: 100%; display: flex; align-items: center; gap: 12px; padding: 12px 14px; border-radius: 16px; border: 0; font: inherit; color: inherit;
      text-align: left; cursor: pointer; background: var(--soft); transition: filter 0.15s; }
    .task:hover { filter: brightness(0.97); }
    .task__icon { width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; flex: none; background: #fff; }
    .task--hot { background: #fff6cc; }
    .task--warn { background: #fdecea; }
    .task--warn .task__icon { color: #b3261e; }
    .task__text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .task__text strong { font-weight: 600; font-size: 14.5px; }
    .task__text span { font-size: 13px; color: var(--muted); }
    .ov-calm { flex: 1; display: flex; align-items: center; gap: 14px; padding: 14px; border-radius: 16px; background: #eef8f1; }
    .ov-calm__icon { width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: #1f9d55; color: #fff; flex: none; }
    .ov-calm span:not(.ov-calm__icon) { font-size: 13.5px; color: var(--muted); }

    .stack-bar { display: flex; height: 12px; border-radius: 99px; overflow: hidden; background: var(--soft); gap: 2px; }
    .stack-bar i { display: block; flex-basis: 0; min-width: 6px; }
    .legend { list-style: none; margin: 0; padding: 0; display: grid; gap: 2px; }
    .legend button { width: 100%; display: flex; align-items: center; gap: 10px; padding: 8px 10px; margin: 0 -10px; width: calc(100% + 20px);
      border: 0; border-radius: 12px; background: none; font: inherit; color: inherit; cursor: pointer; }
    .legend button:hover { background: var(--soft); }
    .legend__dot { width: 10px; height: 10px; border-radius: 3px; flex: none; }
    .legend__label { flex: 1; text-align: left; color: var(--muted); font-size: 14px; }
    .legend strong { font-weight: 600; }

    .ov-wheel__nums { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .ov-wheel__nums div { background: var(--soft); border-radius: 14px; padding: 10px 12px; display: flex; flex-direction: column; }
    .ov-wheel__nums strong { font-size: 20px; font-weight: 650; }
    .ov-wheel__nums span { font-size: 12.5px; color: var(--muted); }
    .ov-wheel__pool { display: grid; gap: 8px; }
    .ov-wheel__pool-row { display: flex; justify-content: space-between; gap: 8px; font-size: 13.5px; color: var(--muted); }
    .ov-wheel__pool-row > span { white-space: nowrap; }
    .ov-wheel__pool-row strong { color: var(--text); font-weight: 600; white-space: nowrap; }
    .ov-wheel__prizes { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
    .ov-wheel__prizes li { padding: 5px 10px; border-radius: 99px; background: #fff4e6; font-size: 13px; }
    .ov-wheel__empty { font-size: 13.5px; }

    .ov-recent__list { list-style: none; margin: 0; padding: 0; display: grid; }
    .rb { display: grid; grid-template-columns: 48px minmax(0, 1fr) auto; grid-template-areas: 'date main st' 'date sum sum'; align-items: center;
      gap: 2px 14px; padding: 12px 0; border-top: 1px solid var(--border); }
    .rb:first-child { border-top: 0; padding-top: 2px; }
    .rb__date { grid-area: date; width: 48px; height: 48px; border-radius: 14px; background: var(--soft); display: flex; flex-direction: column;
      align-items: center; justify-content: center; line-height: 1.05; }
    .rb__date strong { font-size: 17px; font-weight: 650; }
    .rb__date span { font-size: 11.5px; color: var(--muted); }
    .rb__main { grid-area: main; display: flex; flex-direction: column; min-width: 0; }
    .rb__main strong { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .rb__main span { font-size: 13px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .rb__sum { grid-area: sum; font-weight: 600; font-size: 14px; }
    .rb .st { grid-area: st; justify-self: end; }
    .ov-recent__empty { font-size: 14px; padding: 8px 0; }

    .st { display: inline-block; padding: 4px 10px; border-radius: 99px; font-size: 12.5px; font-weight: 500; background: var(--soft); white-space: nowrap; }
    .st--pending { background: #ffd21f; color: #141414; }
    .st--completed { background: #141414; color: #fff; }
    .st--cancelled, .st--expired { background: #fdecea; color: #b3261e; }

    @media (min-width: 720px) {
      .rb { grid-template-columns: 48px minmax(0, 1fr) 140px 130px; grid-template-areas: 'date main sum st'; }
      .rb__sum { text-align: right; }
    }
    @media (min-width: 960px) {
      .ov-kpis { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; }
      .kpi { padding: 20px 22px; }
      .kpi--dark, .kpi:last-child { grid-column: auto; }
      .kpi__value { font-size: 22px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
      .kpi--dark .kpi__value { font-size: 26px; }
      .ov-row { grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr) minmax(0, 1fr); }
    }
  `,
})
export class AdminOverview {
  protected store = inject(AdminStore);
  protected readonly pct = COMMISSION * 100;
  protected readonly parts = LISTING_PARTS;
  protected readonly status = STATUS_LABEL;
  protected readonly round = Math.round;
  private readonly today = todayIso();

  protected recent = computed(() =>
    [...this.store.bookings()].sort((a, b) => b.booking.createdAt.localeCompare(a.booking.createdAt)).slice(0, 5),
  );

  protected tasks = computed<Task[]>(() => {
    const s = this.store.stats();
    const list = this.store.bookings();
    const out: Task[] = [];
    const problems = list.filter((b) => b.booking.status === 'pending' && b.booking.problem && !b.booking.problem.resolution).length;
    if (problems) {
      out.push({ icon: 'info', tone: 'hot', tab: 'bookings', title: `${problems} ta mehmon “Muammo bor” dedi`, sub: 'To‘lov muzlatilgan. 3 ish kuni ichida qaror qabul qiling' });
    }
    if (s?.listings.review) {
      out.push({ icon: 'clock', tone: 'hot', tab: 'review', title: `${s.listings.review} ta e’lon tekshiruvni kutmoqda`, sub: 'Tasdiqlang yoki sababini yozib rad eting' });
    }
    // Hosts who cancel paid stays leave guests stranded (offer 7.5): flag them.
    const since = addDays(this.today, -90);
    const byHost = list.filter((b) => b.booking.status === 'cancelled' && b.booking.cancelledBy === 'host' && b.booking.checkIn >= since);
    if (byHost.length) {
      const per = new Map<string, number>();
      for (const b of byHost) per.set(b.dachaName, (per.get(b.dachaName) ?? 0) + 1);
      const repeat = [...per].filter(([, n]) => n >= 2).map(([name]) => name);
      out.push({
        icon: 'info',
        tone: repeat.length ? 'warn' : 'info',
        tab: 'bookings',
        title: `Uy egalari ${byHost.length} ta to‘langan bronni bekor qildi`,
        sub: repeat.length ? `Takroriy: ${repeat.join(', ')} — e’lonni to‘xtatishni ko‘rib chiqing` : 'Oxirgi 90 kun. Mehmonga muqobil dacha taklif qiling',
      });
    }
    const failed = list.filter((b) => b.payout?.error).length;
    if (failed) out.push({ icon: 'credit-card', tone: 'warn', tab: 'bookings', title: `${failed} ta o‘tkazmada xato`, sub: 'Uy egasining karta rekvizitlarini tekshiring' });
    const week = addDays(this.today, 7);
    const soon = list.filter((b) => b.booking.status === 'pending' && b.booking.checkIn >= this.today && b.booking.checkIn <= week).length;
    if (soon) out.push({ icon: 'calendar', tone: 'info', tab: 'bookings', title: `${soon} ta mehmon 7 kun ichida keladi`, sub: 'Uy egalari tayyor ekanini tekshiring' });
    const unpaid = list.filter((b) => b.booking.status === 'awaiting_payment').length;
    if (unpaid) out.push({ icon: 'wallet', tone: 'info', tab: 'bookings', title: `${unpaid} ta bron to‘lovni kutmoqda`, sub: 'To‘lanmasa, sanalar avtomatik bo‘shaydi' });
    return out;
  });

  avgCheck(s: AdminStats) {
    return s.bookings ? Math.round(s.turnover / s.bookings) : 0;
  }

  paidPct(s: AdminStats) {
    const all = (s.payoutReleased ?? 0) + (s.payoutHeld ?? 0);
    return all ? Math.round(((s.payoutReleased ?? 0) / all) * 100) : 0;
  }

  poolPct(cost: number, pool: number) {
    return pool ? Math.min(100, Math.max(cost ? 2 : 0, Math.round((cost / pool) * 100))) : 0;
  }

  listingTotal(s: AdminStats) {
    return Object.values(s.listings).reduce((a, b) => a + b, 0);
  }

  listingAria(s: AdminStats) {
    return LISTING_PARTS.map((p) => `${p.label}: ${s.listings[p.id]}`).join(', ');
  }

  topPrizes(by: Record<string, number>) {
    return PRIZES.filter((p) => p.kind !== 'none' && by[p.id])
      .map((p) => ({ id: p.id, emoji: p.emoji, short: p.short, n: by[p.id] }))
      .sort((a, b) => b.n - a.n);
  }

  day(iso: string) {
    return Number(iso.slice(8, 10));
  }

  mon(iso: string) {
    return ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'][Number(iso.slice(5, 7)) - 1];
  }
}

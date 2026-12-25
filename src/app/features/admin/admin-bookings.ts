import { guestTypeLabel } from '../../core/guest-types';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { AdminBooking, BookingStatus } from '../../core/models';
import { AdminStore } from '../../core/state/admin.store';
import { PROBLEM_KINDS } from '../../core/arrival';
import { formatPhone } from '../../core/util/format';
import { Icon } from '../../shared/icon';
import { RangePipe, SumPipe } from '../../shared/pipes';

type Filter = 'all' | 'problem' | 'pending' | 'awaiting_payment' | 'completed' | 'cancelled';

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'Hammasi' },
  { id: 'problem', label: 'Murojaatlar' },
  { id: 'pending', label: 'Kutilmoqda' },
  { id: 'awaiting_payment', label: 'To‘lov kutilmoqda' },
  { id: 'completed', label: 'Yakunlangan' },
  { id: 'cancelled', label: 'Bekor' },
];

const STATUS: Record<BookingStatus, string> = {
  awaiting_payment: 'To‘lov kutilmoqda',
  pending: 'Kutilmoqda',
  completed: 'Yakunlangan',
  expired: 'To‘lanmagan',
  cancelled: 'Bekor qilingan',
};

const MON = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];

/** Admin: every booking, with search, status filter and money totals. */
@Component({
  selector: 'app-admin-bookings',
  imports: [Icon, SumPipe, RangePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ab-tools">
      <label class="ab-search">
        <app-icon name="search" [size]="18" />
        <input type="search" placeholder="Dacha, mehmon yoki telefon" aria-label="Bronlarni qidirish"
          [value]="q()" (input)="q.set($any($event.target).value)" />
        @if (q()) { <button type="button" class="ab-search__x" aria-label="Tozalash" (click)="q.set('')"><app-icon name="x" [size]="16" /></button> }
      </label>
      <div class="ab-filters" role="radiogroup" aria-label="Holat">
        @for (f of filters; track f.id) {
          <button type="button" role="radio" [attr.aria-checked]="filter() === f.id" [class.is-active]="filter() === f.id" (click)="filter.set(f.id)">
            {{ f.label }} <span>{{ counts()[f.id] }}</span>
          </button>
        }
      </div>
    </div>

    @if (shown().length) {
      <ul class="ab-sum" aria-label="Jami">
        <li><span>Bronlar</span><strong>{{ shown().length }} ta</strong></li>
        <li><span>Mehmonlar to‘ladi</span><strong>{{ totals().paid | sum }}</strong></li>
        <li><span>Uy egalariga</span><strong>{{ totals().host | sum }}</strong></li>
        <li class="is-dark"><span>Escape ulushi</span><strong>{{ totals().ours | sum }}</strong></li>
      </ul>

      <div class="ab-table" role="table" aria-label="Bronlar">
        <div class="ab-row ab-head" role="row">
          <span role="columnheader">Dacha va sana</span>
          <span role="columnheader">Mehmon</span>
          <span role="columnheader" class="ab-num">Narx</span>
          <span role="columnheader" class="ab-num">Uy egasiga</span>
          <span role="columnheader">Holat</span>
        </div>
        @for (b of shown(); track b.booking.id) {
          <div class="ab-row" role="row">
            <span role="cell" class="ab-main">
              <span class="ab-date" aria-hidden="true"><strong>{{ day(b.booking.checkIn) }}</strong><span>{{ mon(b.booking.checkIn) }}</span></span>
              <span class="ab-col">
                <strong>{{ b.dachaName }}</strong>
                <span>{{ b.booking.checkIn | range: b.booking.checkOut }} · {{ b.booking.nights }} kecha · {{ b.booking.guests }} mehmon@if (b.booking.guestType) { · {{ typeLabel(b.booking.guestType) }} }</span>
                @if (b.hostPhones?.length) {
                  <span class="ab-phones">Dacha: @for (p of b.hostPhones; track p; let last = $last) { <a [href]="'tel:' + p">{{ phone(p) }}</a>@if (!last) {, } }</span>
                }
                @if (b.booking.prize; as p) {
                  @if (p.kind !== 'none') { <span class="ab-prize">{{ p.emoji }} {{ p.title }}</span> }
                }
              </span>
            </span>
            <span role="cell" class="ab-col ab-guest">
              <span>{{ b.guestName }}</span>
              @if (b.guestPhone) { <a [href]="'tel:' + b.guestPhone">{{ phone(b.guestPhone) }}</a> }
            </span>
            <span role="cell" class="ab-col ab-num ab-price" data-label="Narx">
              <strong>{{ b.booking.subtotal | sum }}</strong>
              @if (b.booking.paid !== b.booking.subtotal) { <span>karta: {{ b.booking.paid | sum }}</span> }
            </span>
            <span role="cell" class="ab-col ab-num ab-host" data-label="Uy egasiga">
              @if (b.payout; as p) {
                <strong>{{ p.amount | sum }}</strong>
                <span class="ab-pay" [class.is-done]="p.status === 'released'" [class.is-err]="p.error" [attr.title]="p.error || null">
                  {{ p.status === 'released' ? '✓ o‘tkazildi' : p.error ? 'xato, qayta urinadi' : 'kelgach o‘tkaziladi' }}</span>
              } @else { <span>—</span> }
            </span>
            <span role="cell" class="ab-st"><span class="st" [class]="'st st--' + b.booking.status">{{ status[b.booking.status] }}</span></span>
            @if (openProblem(b)) {
              <div class="ab-problem" role="cell">
                <p class="ab-problem__head"><app-icon name="info" [size]="16" /> <strong>Mehmon murojaati: {{ kindLabel(b) }}</strong>
                  <span>· to‘lov muzlatilgan</span></p>
                <p class="ab-problem__text">“{{ b.booking.problem!.text }}”</p>
                <div class="ab-problem__act">
                  <input class="input" maxlength="300" placeholder="Qaror sababi (mehmon va uy egasi ko‘radi)"
                    [value]="notes()[b.booking.id] ?? ''" (input)="setNote(b.booking.id, $any($event.target).value)" />
                  <button type="button" class="btn btn--primary btn--sm" [disabled]="busy() === b.booking.id" (click)="resolve(b, 'refunded')">Mehmonga qaytarish</button>
                  <button type="button" class="btn btn--outline btn--sm" [disabled]="busy() === b.booking.id" (click)="resolve(b, 'released')">Uy egasiga o‘tkazish</button>
                </div>
                @if (errors()[b.booking.id]) { <p class="ab-problem__err" role="alert">{{ errors()[b.booking.id] }}</p> }
              </div>
            }
          </div>
        }
      </div>
    } @else if (!store.loading()) {
      <div class="ab-empty">
        <span class="ab-empty__icon"><app-icon [name]="q() ? 'search' : 'luggage'" [size]="24" /></span>
        <p class="ab-empty__title">{{ q() ? '“' + q() + '” bo‘yicha hech narsa topilmadi' : store.bookings().length ? 'Bu holatda bron yo‘q' : 'Hali bron yo‘q' }}</p>
        @if (q() || filter() !== 'all') {
          <button type="button" class="btn btn--outline btn--sm" (click)="q.set(''); filter.set('all')">Filtrni tozalash</button>
        }
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 14px; }
    .ab-problem { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border-radius: 16px;
      background: #fdecea; color: #7a1c15; }
    .ab-problem p { margin: 0; }
    .ab-problem__head { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 14px; }
    .ab-problem__head span { opacity: 0.8; }
    .ab-problem__text { font-size: 14px; color: #3b0d09; }
    .ab-problem__act { display: flex; flex-wrap: wrap; gap: 8px; }
    .ab-problem__act .input { flex: 1 1 240px; height: 40px; background: #fff; }
    .ab-problem__err { font-size: 13px; }
    .ab-tools { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; }
    .ab-search { flex: 1 1 260px; display: flex; align-items: center; gap: 10px; height: 46px; padding: 0 14px; border-radius: 99px;
      background: var(--surface); border: 1px solid var(--border); color: var(--muted); }
    .ab-search:focus-within { border-color: #141414; }
    .ab-search input { flex: 1; min-width: 0; border: 0; outline: 0; background: none; font: inherit; font-size: 14.5px; color: var(--text); }
    .ab-search input::-webkit-search-cancel-button { display: none; }
    .ab-search__x { border: 0; background: var(--soft); width: 26px; height: 26px; border-radius: 50%; display: grid; place-items: center; cursor: pointer; color: var(--text); }
    .ab-filters { display: flex; gap: 6px; overflow-x: auto; scrollbar-width: none; max-width: 100%; }
    .ab-filters button { flex: none; display: inline-flex; align-items: center; gap: 6px; height: 40px; padding: 0 14px; border-radius: 99px; border: 1px solid var(--border);
      background: var(--surface); font: inherit; font-size: 13.5px; color: var(--text); cursor: pointer; white-space: nowrap; }
    .ab-filters button span { font-size: 12px; font-weight: 600; color: var(--muted); }
    .ab-filters button.is-active { background: #141414; border-color: #141414; color: #fff; }
    .ab-filters button.is-active span { color: #ffd21f; }

    .ab-sum { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .ab-sum li { background: var(--surface); border-radius: 18px; padding: 12px 16px; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .ab-sum span { font-size: 12.5px; color: var(--muted); }
    .ab-sum strong { font-size: 17px; font-weight: 650; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ab-sum .is-dark { background: #141414; color: #fff; }
    .ab-sum .is-dark span { color: rgb(255 255 255 / 0.65); }
    .ab-sum .is-dark strong { color: #ffd21f; }

    .ab-table { background: var(--surface); border-radius: 22px; overflow: hidden; }
    .ab-row { display: grid; gap: 8px 16px; padding: 14px 18px; border-top: 1px solid var(--border); align-items: center; }
    .ab-row:first-child { border-top: 0; }
    .ab-row:not(.ab-head):hover { background: #fafafa; }
    .ab-head { display: none; }
    @media (max-width: 759px) {
      .ab-row { grid-template-columns: minmax(0, 1fr) auto; grid-template-areas: 'main main' 'guest st' 'price host'; gap: 10px 12px; padding: 14px 16px; }
      .ab-main { grid-area: main; }
      .ab-guest { grid-area: guest; flex-direction: row; flex-wrap: wrap; gap: 0 8px; align-items: baseline; }
      .ab-st { grid-area: st; justify-self: end; }
      .ab-price { grid-area: price; }
      .ab-host { grid-area: host; text-align: right; align-items: flex-end; }
      .ab-price, .ab-host { background: var(--soft); border-radius: 12px; padding: 8px 10px; }
      .ab-price::before, .ab-host::before { content: attr(data-label); font-size: 11.5px; color: var(--muted); }
    }
    .ab-main { display: flex; gap: 12px; align-items: center; min-width: 0; }
    .ab-date { width: 46px; height: 46px; flex: none; border-radius: 14px; background: var(--soft); display: flex; flex-direction: column; align-items: center;
      justify-content: center; line-height: 1.05; }
    .ab-date strong { font-size: 16px; font-weight: 650; }
    .ab-date span { font-size: 11px; color: var(--muted); }
    .ab-col { display: flex; flex-direction: column; gap: 2px; min-width: 0; font-size: 14px; }
    .ab-col > span, .ab-col > a { font-size: 13px; color: var(--muted); }
    .ab-col strong { font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ab-col a:hover { color: var(--text); }
    .ab-prize { align-self: flex-start; margin-top: 3px; padding: 2px 8px; border-radius: 99px; background: #fff4e6; color: var(--text) !important; font-size: 12px !important; }
    .ab-pay.is-done { color: #137a3a !important; }
    .ab-pay.is-err { color: #b3261e !important; }

    .st { display: inline-block; padding: 4px 10px; border-radius: 99px; font-size: 12.5px; font-weight: 500; background: var(--soft); white-space: nowrap; }
    .st--pending { background: #ffd21f; color: #141414; }
    .st--completed { background: #141414; color: #fff; }
    .st--cancelled, .st--expired { background: #fdecea; color: #b3261e; }

    .ab-empty { background: var(--surface); border-radius: 22px; padding: 44px 24px; display: flex; flex-direction: column; align-items: center; gap: 8px; text-align: center; }
    .ab-empty p { margin: 0; }
    .ab-empty__title { font-size: 16px; font-weight: 600; }
    .ab-empty__icon { width: 56px; height: 56px; border-radius: 50%; display: grid; place-items: center; background: var(--soft); margin-bottom: 6px; }
    .ab-empty .btn { margin-top: 8px; color: var(--text); }
    .btn--sm { height: 38px; padding: 0 16px; font-size: 14px; }

    @media (min-width: 760px) {
      .ab-sum { grid-template-columns: repeat(4, minmax(0, 1fr)); }
      .ab-row { grid-template-columns: minmax(0, 2.2fr) minmax(0, 1.2fr) minmax(0, 1fr) minmax(0, 1.1fr) 140px; }
      .ab-head { display: grid; padding: 12px 18px; background: var(--soft); font-size: 12px; color: var(--muted); font-weight: 500;
        text-transform: uppercase; letter-spacing: 0.04em; }
      .ab-num { text-align: right; align-items: flex-end; }
    }
  `,
})
export class AdminBookings {
  protected typeLabel = guestTypeLabel;
  protected store = inject(AdminStore);
  protected readonly filters = FILTERS;
  protected readonly status = STATUS;
  protected filter = signal<Filter>('all');
  protected q = signal('');

  private searched = computed(() => {
    const q = this.q().trim().toLowerCase();
    const digits = q.replace(/\D/g, '');
    if (!q) return this.store.bookings();
    return this.store.bookings().filter(
      (b) =>
        b.dachaName.toLowerCase().includes(q) ||
        b.guestName.toLowerCase().includes(q) ||
        (digits.length >= 3 && b.guestPhone.replace(/\D/g, '').includes(digits)),
    );
  });

  protected counts = computed(() => {
    const c: Record<Filter, number> = { all: 0, problem: 0, pending: 0, awaiting_payment: 0, completed: 0, cancelled: 0 };
    for (const b of this.searched()) {
      c.all++;
      if (this.openProblem(b)) c.problem++;
      const s = b.booking.status === 'expired' ? 'cancelled' : b.booking.status;
      if (s in c) c[s as Filter]++;
    }
    return c;
  });

  protected shown = computed(() => {
    const f = this.filter();
    const list = this.searched();
    if (f === 'all') return list;
    if (f === 'problem') return list.filter((b) => this.openProblem(b));
    return list.filter((b) => b.booking.status === f || (f === 'cancelled' && b.booking.status === 'expired'));
  });

  /** Money of paid bookings in view (cancelled ones count only what was kept). */
  protected totals = computed(() => {
    let paid = 0;
    let host = 0;
    for (const b of this.shown()) {
      if (!this.isPaid(b)) continue;
      paid += b.booking.paid - (b.booking.refund ?? 0);
      host += b.payout?.amount ?? 0;
    }
    return { paid, host, ours: Math.max(0, paid - host) };
  });

  protected openProblem(b: AdminBooking) {
    return !!b.booking.problem && !b.booking.problem.resolution && b.booking.status === 'pending';
  }

  protected kindLabel(b: AdminBooking) {
    return b.booking.problem ? PROBLEM_KINDS[b.booking.problem.kind] : '';
  }

  protected notes = signal<Partial<Record<string, string>>>({});
  protected busy = signal<string | null>(null);
  protected errors = signal<Partial<Record<string, string>>>({});

  setNote(id: string, v: string) {
    this.notes.update((n) => ({ ...n, [id]: v }));
  }

  async resolve(b: AdminBooking, decision: 'released' | 'refunded') {
    const note = (this.notes()[b.booking.id] ?? '').trim();
    if (note.length < 5) {
      this.errors.update((e) => ({ ...e, [b.booking.id]: 'Qaror sababini yozing (mehmon ko‘radi)' }));
      return;
    }
    this.busy.set(b.booking.id);
    this.errors.update((e) => ({ ...e, [b.booking.id]: '' }));
    try {
      await this.store.resolveProblem(b.booking.id, decision, note);
    } catch (err) {
      this.errors.update((e) => ({ ...e, [b.booking.id]: (err as Error).message }));
    }
    this.busy.set(null);
  }

  private isPaid(b: AdminBooking) {
    return b.booking.status === 'pending' || b.booking.status === 'completed' || (b.booking.status === 'cancelled' && b.booking.paid > 0);
  }

  phone(p: string) {
    return formatPhone(p);
  }

  day(iso: string) {
    return Number(iso.slice(8, 10));
  }

  mon(iso: string) {
    return MON[Number(iso.slice(5, 7)) - 1];
  }
}

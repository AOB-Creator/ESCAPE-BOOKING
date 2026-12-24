import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { HostBooking } from '../../core/models';
import { COMMISSION, HostStore, hostShareOf } from '../../core/state/host.store';
import { todayIso } from '../../core/util/format';
import { Icon } from '../../shared/icon';
import { RangePipe, SumPipe } from '../../shared/pipes';

const MON = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];

/** Host earnings: what came in, what is on the way, per month and per dacha. */
@Component({
  selector: 'app-host-earnings',
  imports: [Icon, SumPipe, RangePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="he-sum">
      <li class="is-dark"><span>Ishlab topilgan</span><strong>{{ host.earned() | sum }}</strong><small>kartangizga o‘tkazilgan yoki o‘tkazilmoqda</small></li>
      <li><span>Kutilmoqda</span><strong>{{ host.expected() | sum }}</strong><small>mehmonlar kelgach o‘tkaziladi</small></li>
      <li><span>Mehmonlar to‘lagan</span><strong>{{ gross() | sum }}</strong><small>{{ all().length }} ta bron</small></li>
      <li><span>Xizmat haqi, {{ pct }}%</span><strong>{{ fee() | sum }}</strong><small>faqat bron bo‘lganda</small></li>
    </ul>

    <section class="card" aria-labelledby="he-m">
      <div class="card__head">
        <h3 class="card__title" id="he-m">Oylar bo‘yicha</h3>
        <span class="legend"><i class="is-paid"></i> O‘tkazilgan <i class="is-wait"></i> Kutilmoqda</span>
      </div>
      <div class="months" role="img" [attr.aria-label]="monthsLabel()">
        @for (m of months(); track m.key) {
          <div class="months__col" [title]="m.label + ': ' + (m.paid + m.wait)">
            <span class="months__val">{{ m.short }}</span>
            <span class="months__track">
              <span class="months__stack" [style.height.%]="m.h">
                <span class="is-wait" [style.flex-grow]="m.wait"></span>
                <span class="is-paid" [style.flex-grow]="m.paid"></span>
              </span>
            </span>
            <span class="months__lbl" [class.is-now]="m.now">{{ m.label }}</span>
          </div>
        }
      </div>
    </section>

    <section class="card" aria-labelledby="he-d">
      <h3 class="card__title" id="he-d">Dachalar bo‘yicha</h3>
      @if (byDacha().length) {
        <ul class="bars">
          @for (d of byDacha(); track d.id) {
            <li>
              <span class="bars__name">{{ d.name }}</span>
              <span class="bars__track"><i [style.width.%]="d.w"></i></span>
              <span class="bars__val"><b>{{ d.sum | sum }}</b> <span>{{ d.n }} bron · {{ d.nights }} kecha</span></span>
            </li>
          }
        </ul>
      } @else { <p class="none">Hali bron yo‘q.</p> }
    </section>

    <section class="card" aria-labelledby="he-p">
      <h3 class="card__title" id="he-p">To‘lovlar tarixi</h3>
      @if (all().length) {
        <div class="pays" role="table" aria-label="To‘lovlar">
          <div class="pays__row pays__head" role="row">
            <span role="columnheader">Bron</span><span role="columnheader" class="r">Mehmon to‘ladi</span>
            <span role="columnheader" class="r">Xizmat haqi</span><span role="columnheader" class="r">Sizga</span><span role="columnheader">Holat</span>
          </div>
          @for (b of all(); track b.booking.id) {
            <div class="pays__row" role="row">
              <span role="cell" class="pays__main"><b>{{ host.nameOf(b) }}</b>
                <span>{{ b.guestName }} · {{ b.booking.checkIn | range: b.booking.checkOut }}</span></span>
              <span role="cell" class="r" data-l="Mehmon to‘ladi">{{ b.booking.subtotal | sum }}</span>
              <span role="cell" class="r" data-l="Xizmat haqi">−{{ b.booking.subtotal - base(b) | sum }}</span>
              <span role="cell" class="r pays__you" data-l="Sizga">{{ share(b) | sum }}
                @if (gift(b)) { <small>shu jumladan sovg‘a {{ gift(b) | sum }}</small> }</span>
              <span role="cell"><span class="st" [class.is-paid]="b.arrived">
                @if (b.arrived) { <app-icon name="check" [size]="13" [stroke]="2.4" /> O‘tkazildi } @else { Mehmon kelgach }</span></span>
            </div>
          }
        </div>
      } @else { <p class="none">Birinchi bron kelgach, to‘lovlar shu yerda ko‘rinadi.</p> }
      <p class="note"><app-icon name="info" [size]="15" /> Pul mehmon kelganini tasdiqlaganingizdan keyin kartangizga o‘tkaziladi.
        Xizmat haqi faqat bo‘lgan bronlardan olinadi, oylik to‘lov yo‘q.</p>
    </section>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 16px; }
    .he-sum { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
    .he-sum li { background: var(--surface); border-radius: 22px; padding: 16px 18px; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
    .he-sum span, .he-sum small { font-size: 12.5px; color: var(--muted); }
    .he-sum strong { font-size: 16px; font-weight: 650; white-space: nowrap; }
    .he-sum li:last-child { grid-column: 1 / -1; }
    .he-sum .is-dark { background: #141414; color: #fff; grid-column: 1 / -1; }
    .he-sum .is-dark span, .he-sum .is-dark small { color: rgb(255 255 255 / 0.65); }
    .he-sum .is-dark strong { color: #ffd21f; font-size: 24px; }
    .card { background: var(--surface); border-radius: 22px; padding: 18px 20px; min-width: 0; }
    .card__head { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
    .card__title { margin: 0; font-size: 16px; font-weight: 600; }
    .none { margin: 12px 0 0; color: var(--muted); font-size: 14px; }
    .legend { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--muted); }
    .legend i { width: 10px; height: 10px; border-radius: 3px; display: inline-block; margin-left: 8px; }
    .is-paid { background: #141414; }
    .is-wait { background: #ffd21f; }

    .months { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 8px; height: 220px; margin-top: 16px; }
    .months__col { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }
    .months__val { font-size: 11.5px; color: var(--muted); white-space: nowrap; }
    .months__track { flex: 1; width: 100%; max-width: 44px; display: flex; flex-direction: column; justify-content: flex-end; }
    .months__stack { display: flex; flex-direction: column; width: 100%; border-radius: 6px 6px 0 0; overflow: hidden; min-height: 2px; background: var(--soft); }
    .months__stack span { flex-basis: 0; }
    .months__lbl { font-size: 12.5px; color: var(--muted); }
    .months__lbl.is-now { color: var(--text); font-weight: 600; }

    .bars { list-style: none; margin: 14px 0 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
    .bars li { display: grid; grid-template-columns: minmax(0, 1fr); gap: 4px; }
    .bars__name { font-size: 14px; font-weight: 500; }
    .bars__track { height: 10px; border-radius: 99px; background: var(--soft); overflow: hidden; }
    .bars__track i { display: block; height: 100%; background: #141414; border-radius: inherit; min-width: 4px; }
    .bars__val { font-size: 13px; display: flex; gap: 8px; }
    .bars__val b { font-weight: 600; }
    .bars__val span { color: var(--muted); }

    .pays { margin-top: 12px; }
    .pays__row { display: grid; gap: 6px 12px; padding: 12px 0; border-top: 1px solid var(--border); font-size: 14px; align-items: center;
      grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .pays__head { display: none; }
    .pays__main { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 2px; min-width: 0; }
    .pays__main b { font-weight: 600; }
    .pays__main span { color: var(--muted); font-size: 13px; }
    .pays__row > [data-l]::before { content: attr(data-l); display: block; font-size: 11.5px; color: var(--muted); }
    .pays__you { font-weight: 600; }
    .pays__you small { display: block; font-weight: 400; font-size: 12px; color: var(--muted); }
    .st { display: inline-flex; align-items: center; gap: 4px; padding: 4px 10px; border-radius: 99px; font-size: 12.5px; font-weight: 500;
      background: #fff4c2; color: #6b5300; white-space: nowrap; }
    .st.is-paid { background: #dcf5e3; color: #137a3a; }
    .note { display: flex; gap: 8px; align-items: flex-start; margin: 14px 0 0; padding: 12px 14px; border-radius: 14px; background: var(--soft);
      font-size: 13px; color: var(--muted); }
    .note app-icon { flex: none; margin-top: 1px; }

    @media (min-width: 760px) {
      .bars li { grid-template-columns: 180px minmax(0, 1fr) 230px; gap: 14px; align-items: center; }
      .bars__val { justify-content: flex-end; white-space: nowrap; }
      .pays__row { grid-template-columns: minmax(0, 2fr) repeat(3, minmax(0, 1fr)) 130px; }
      .pays__head { display: grid; font-size: 12px; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; border-top: 0; }
      .pays__main { grid-column: auto; }
      .pays__row > [data-l]::before { display: none; }
      .r { text-align: right; }
    }
    @media (min-width: 960px) {
      .he-sum { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
      .he-sum .is-dark, .he-sum li:last-child { grid-column: auto; }
      .he-sum li { padding: 20px 22px; }
      .he-sum strong { font-size: 22px; overflow: hidden; text-overflow: ellipsis; }
    }
  `,
})
export class HostEarnings {
  protected host = inject(HostStore);
  protected readonly pct = COMMISSION * 100;

  protected all = computed(() => [...this.host.bookings()].sort((a, b) => b.booking.checkIn.localeCompare(a.booking.checkIn)));
  protected gross = computed(() => this.all().reduce((s, b) => s + b.booking.subtotal, 0));
  protected fee = computed(() => this.all().reduce((s, b) => s + b.booking.subtotal - this.base(b), 0));

  /** Five months back, the current one and two ahead (by arrival date). */
  protected months = computed(() => {
    const now = todayIso().slice(0, 7);
    const [y, m] = now.split('-').map(Number);
    const keys = Array.from({ length: 8 }, (_, i) => {
      const d = new Date(Date.UTC(y, m - 1 - 5 + i, 1));
      return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
    });
    const rows = keys.map((key) => ({ key, paid: 0, wait: 0 }));
    for (const b of this.host.bookings()) {
      const r = rows.find((x) => x.key === b.booking.checkIn.slice(0, 7));
      if (r) r[b.arrived ? 'paid' : 'wait'] += hostShareOf(b);
    }
    const max = Math.max(1, ...rows.map((r) => r.paid + r.wait));
    return rows.map((r) => ({
      ...r,
      now: r.key === now,
      label: MON[Number(r.key.slice(5)) - 1],
      short: r.paid + r.wait ? compact(r.paid + r.wait) : '',
      h: ((r.paid + r.wait) / max) * 100,
    }));
  });
  protected monthsLabel = computed(() => this.months().map((m) => `${m.label}: ${m.paid + m.wait} so‘m`).join(', '));

  protected byDacha = computed(() => {
    const map = new Map<string, { id: string; name: string; sum: number; n: number; nights: number }>();
    for (const b of this.host.bookings()) {
      const id = b.booking.dachaId;
      const row = map.get(id) ?? { id, name: this.host.nameOf(b), sum: 0, n: 0, nights: 0 };
      row.sum += hostShareOf(b);
      row.n++;
      row.nights += b.booking.nights;
      map.set(id, row);
    }
    const list = [...map.values()].sort((a, b) => b.sum - a.sum);
    const max = Math.max(1, ...list.map((r) => r.sum));
    return list.map((r) => ({ ...r, w: (r.sum / max) * 100 }));
  });

  share = hostShareOf;

  /** Payout without a wheel gift. */
  base(b: HostBooking) {
    return hostShareOf(b) - this.gift(b);
  }

  gift(b: HostBooking) {
    const p = b.booking.prize;
    return p?.kind === 'item' && p.status !== 'cancelled' ? p.cost : 0;
  }
}

function compact(n: number) {
  return n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace('.0', '').replace('.', ',')} mln` : `${Math.round(n / 1000)} ming`;
}

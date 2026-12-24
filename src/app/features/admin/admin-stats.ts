import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ANALYTICS_PERIODS } from '../../core/analytics';
import { REGION_NAMES } from '../../core/data/mock-data';
import { AnalyticsTotals, BookingStatus, PaymentMethod, RegionId } from '../../core/models';
import { AdminStore } from '../../core/state/admin.store';
import { formatNumber, formatSum } from '../../core/util/format';
import { Icon } from '../../shared/icon';
import { NumPipe, SumPipe } from '../../shared/pipes';

type Metric = 'turnover' | 'commission' | 'bookings';

const PERIOD_LABELS: Record<number, string> = { 7: '7 kun', 30: '30 kun', 90: '3 oy', 365: '12 oy' };
const METRICS: { id: Metric; label: string }[] = [
  { id: 'turnover', label: 'Aylanma' },
  { id: 'commission', label: 'Xizmat haqi' },
  { id: 'bookings', label: 'Bronlar' },
];
const STATUS_LABELS: Record<BookingStatus, string> = {
  completed: 'Yakunlangan',
  pending: 'To‘langan, kutilmoqda',
  awaiting_payment: 'To‘lov kutilmoqda',
  expired: 'To‘lanmagan',
  cancelled: 'Bekor qilingan',
};
const METHOD_LABELS: Record<PaymentMethod, string> = { payme: 'Payme', click: 'Click', uzum: 'Uzum', card: 'Bank kartasi' };
const WEEKDAYS = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];

/** Compact money for axes and tight labels: 1,2 mlrd / 350 mln / 900 ming. */
function short(v: number): string {
  const f = (n: number) => (Math.round(n * 10) / 10).toString().replace('.', ',');
  if (v >= 1e9) return `${f(v / 1e9)} mlrd`;
  if (v >= 1e6) return `${f(v / 1e6)} mln`;
  if (v >= 1e3) return `${Math.round(v / 1e3)} ming`;
  return String(v);
}

/** Full sum while it fits a stat tile, else 221,3 mln so‘m. */
const money = (v: number) => (v >= 1_000_000 ? `${short(v)} so‘m` : formatSum(v));

/** A round axis top and four gridlines. */
function niceMax(v: number): number {
  if (v <= 0) return 4;
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  const top = [1, 2, 2.5, 4, 5, 8, 10].map((m) => m * p).find((m) => m >= v) ?? 10 * p;
  return top;
}

@Component({
  selector: 'app-admin-stats',
  imports: [Icon, SumPipe, NumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="st-bar">
      <div class="seg" role="radiogroup" aria-label="Davr">
        @for (p of periods; track p) {
          <button type="button" role="radio" [attr.aria-checked]="store.period() === p" [class.is-active]="store.period() === p"
            (click)="store.setPeriod(p)">{{ periodLabels[p] }}</button>
        }
      </div>
      @if (a(); as a) {
        <span class="meta">{{ range() }} · oldingi {{ periodLabels[a.days] }} bilan solishtirilgan</span>
      }
    </div>

    @if (a(); as a) {
      @if (a.sample) {
        <p class="st-sample"><app-icon name="info" [size]="16" />
          <span><strong>Namunaviy ma’lumot.</strong> Demo rejimda grafiklar o‘ylab topilgan tarix ustiga shu brauzerdagi haqiqiy bronlarni qo‘shib chiziladi. Serverda faqat haqiqiy bronlar.</span></p>
      }

      <ul class="st-kpis" aria-label="Asosiy ko‘rsatkichlar">
        @for (k of kpis(); track k.label) {
          <li class="kpi" [class.kpi--dark]="$first">
            <span class="kpi__label">{{ k.label }}</span>
            <strong>{{ k.value }}</strong>
            <span class="kpi__foot">
              @if (k.delta !== null) {
                <span class="kpi__delta" [class.is-good]="k.good && k.delta !== 0" [class.is-bad]="k.good === false && k.delta !== 0">
                  @if (k.delta !== 0) { <app-icon [name]="k.delta > 0 ? 'trending-up' : 'trending-down'" [size]="14" /> }
                  {{ k.delta > 0 ? '+' : '' }}{{ k.delta }}%</span>
                <span class="kpi__vs">oldingi davrga</span>
              } @else {
                <span class="kpi__delta">yangi</span>
                <span class="kpi__vs">oldin yo‘q edi</span>
              }
            </span>
          </li>
        }
      </ul>

      <section class="st-card st-main" aria-labelledby="ch-h">
        <div class="st-card__head">
          <div>
            <h3 class="st-card__title" id="ch-h">{{ metricLabel() }} dinamikasi</h3>
            <p class="meta">Bron qilingan kun bo‘yicha · {{ a.days <= 31 ? 'kunlik' : a.days <= 120 ? 'haftalik' : 'oylik' }}</p>
          </div>
          <div class="st-card__tools">
            <div class="seg seg--sm" role="radiogroup" aria-label="Ko‘rsatkich">
              @for (m of metrics; track m.id) {
                <button type="button" role="radio" [attr.aria-checked]="metric() === m.id" [class.is-active]="metric() === m.id"
                  (click)="metric.set(m.id)">{{ m.label }}</button>
              }
            </div>
            <button type="button" class="link-btn meta" (click)="table.set(!table())">{{ table() ? 'Grafik' : 'Jadval' }}</button>
          </div>
        </div>

        @if (!table()) {
          <div class="chart" (mouseleave)="hover.set(-1)">
            <div class="chart__grid" aria-hidden="true">
              @for (t of ticks(); track $index) {
                <div class="chart__line" [style.bottom.%]="t.at"><span>{{ t.label }}</span></div>
              }
            </div>
            <div class="chart__plot" role="img" [attr.aria-label]="chartSummary()">
              @for (p of bars(); track p.start; let i = $index) {
                <div class="chart__col" (mouseenter)="hover.set(i)" (focus)="hover.set(i)" (blur)="hover.set(-1)" tabindex="0"
                  [attr.aria-label]="p.label + ': ' + p.text">
                  <span class="chart__bar" [class.is-on]="hover() === i" [style.height.%]="p.h"></span>
                  @if (hover() === i) {
                    <span class="chart__tip" [class.is-right]="i > bars().length * 0.6" [class.is-left]="i < bars().length * 0.25">
                      <b>{{ p.range }}</b>
                      <span>Aylanma: {{ p.turnover | sum }}</span>
                      <span>Xizmat haqi: {{ p.commission | sum }}</span>
                      <span>Bronlar: {{ p.bookings }}</span>
                    </span>
                  }
                </div>
              }
            </div>
            <div class="chart__axis" aria-hidden="true">
              @for (p of bars(); track p.start; let i = $index) {
                <span>{{ i % labelEvery() === 0 ? p.label : '' }}</span>
              }
            </div>
          </div>
        } @else {
          <div class="st-table st-table--scroll">
            <table>
              <thead><tr><th>Davr</th><th>Bronlar</th><th>Aylanma</th><th>Xizmat haqi</th></tr></thead>
              <tbody>
                @for (p of bars(); track p.start) {
                  <tr><td>{{ p.range }}</td><td>{{ p.bookings }}</td><td>{{ p.turnover | sum }}</td><td>{{ p.commission | sum }}</td></tr>
                }
              </tbody>
            </table>
          </div>
        }
      </section>

      <div class="st-grid">
        <section class="st-card" aria-labelledby="rg-h">
          <h3 class="st-card__title" id="rg-h">Hududlar</h3>
          <p class="meta">Aylanma bo‘yicha</p>
          @if (regions().length) {
            <ul class="hbars">
              @for (r of regions(); track r.id) {
                <li>
                  <span class="hbars__name">{{ r.name }}</span>
                  <span class="hbars__track"><span class="hbars__fill" [style.width.%]="r.w"></span></span>
                  <span class="hbars__val"><b>{{ r.short }}</b> <span class="meta">{{ r.bookings }} bron · {{ r.share }}%</span></span>
                </li>
              }
            </ul>
          } @else { <p class="st-none">Bu davrda to‘langan bron yo‘q.</p> }
        </section>

        <section class="st-card" aria-labelledby="wd-h">
          <h3 class="st-card__title" id="wd-h">Qaysi kunlari kelishadi</h3>
          <p class="meta">Kelish kuni bo‘yicha bronlar</p>
          <div class="wd" role="img" [attr.aria-label]="weekdaySummary()">
            @for (w of weekdays(); track w.day) {
              <div class="wd__col" [title]="w.day + ': ' + w.n + ' bron'">
                <span class="wd__n">{{ w.n }}</span>
                <span class="wd__track"><span class="wd__bar" [class.is-top]="w.top" [style.height.%]="w.h"></span></span>
                <span class="wd__day">{{ w.day }}</span>
              </div>
            }
          </div>
        </section>

        <section class="st-card" aria-labelledby="fn-h">
          <h3 class="st-card__title" id="fn-h">Bronlar holati</h3>
          <p class="meta">Davrda qilingan {{ statusTotal() | num }} ta bron</p>
          <ul class="sts">
            @for (s of statuses(); track s.id) {
              <li>
                <span class="sts__dot" [class]="'sts__dot is-' + s.id" aria-hidden="true"></span>
                <span class="sts__name">{{ s.label }}</span>
                <b>{{ s.n | num }}</b>
                <span class="meta sts__pct">{{ s.share }}%</span>
              </li>
            }
          </ul>
          <ul class="st-mini">
            <li><b>{{ a.totals.paidRate }}%</b><span class="meta">to‘lovgacha yetgan</span></li>
            <li><b>{{ a.totals.leadDays }} kun</b><span class="meta">oldindan bron qilishadi</span></li>
            <li><b>{{ decimal(a.totals.avgNights) }}</b><span class="meta">kecha o‘rtacha</span></li>
          </ul>
        </section>

        <section class="st-card" aria-labelledby="pm-h">
          <h3 class="st-card__title" id="pm-h">To‘lov usullari</h3>
          <p class="meta">To‘langan bronlar soni</p>
          @if (methods().length) {
            <ul class="hbars">
              @for (m of methods(); track m.id) {
                <li>
                  <span class="hbars__name">{{ m.name }}</span>
                  <span class="hbars__track"><span class="hbars__fill" [style.width.%]="m.w"></span></span>
                  <span class="hbars__val"><b>{{ m.n | num }}</b> <span class="meta">{{ m.share }}%</span></span>
                </li>
              }
            </ul>
          } @else { <p class="st-none">Bu davrda to‘lov yo‘q.</p> }
        </section>
      </div>

      <section class="st-card" aria-labelledby="tp-h">
        <h3 class="st-card__title" id="tp-h">Eng ko‘p daromad keltirgan dachalar</h3>
        @if (a.top.length) {
          <div class="st-table">
            <table>
              <thead><tr><th>#</th><th>Dacha</th><th>Hudud</th><th>Bronlar</th><th>Kechalar</th><th>Aylanma</th><th>Ulushi</th></tr></thead>
              <tbody>
                @for (t of a.top; track t.id; let i = $index) {
                  <tr>
                    <td class="meta">{{ i + 1 }}</td>
                    <td><strong>{{ t.name }}</strong></td>
                    <td>{{ regionName(t.region) }}</td>
                    <td>{{ t.bookings }}</td>
                    <td>{{ t.nights }}</td>
                    <td><strong>{{ t.turnover | sum }}</strong></td>
                    <td><span class="share"><span class="share__track"><span [style.width.%]="share(t.turnover)"></span></span>{{ share(t.turnover) }}%</span></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else { <p class="st-none">Bu davrda to‘langan bron yo‘q.</p> }
      </section>
    } @else if (store.loading()) {
      <p class="muted">Yuklanmoqda…</p>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 16px; }
    .st-bar { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
    .seg { display: inline-flex; padding: 4px; border-radius: 99px; background: var(--surface); border: 1px solid var(--border); max-width: 100%; overflow-x: auto; }
    .seg button { border: 0; background: none; font: inherit; font-size: 14px; padding: 7px 14px; border-radius: 99px; color: var(--muted); cursor: pointer; white-space: nowrap; }
    .seg button.is-active { background: #141414; color: #fff; }
    .seg--sm button { font-size: 13px; padding: 5px 12px; }
    .st-sample { display: flex; gap: 8px; align-items: flex-start; margin: 0; padding: 12px 14px; border-radius: 16px; background: #fff8d6; font-size: 13.5px; }
    .st-sample app-icon { flex: none; margin-top: 2px; }
    .st-sample strong { font-weight: 600; }

    .st-kpis { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .kpi { background: var(--surface); border-radius: 22px; padding: 16px 18px; display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .kpi__label { font-size: 13px; color: var(--muted); }
    .kpi strong { font-size: 19px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .kpi__foot { display: flex; align-items: center; gap: 4px 8px; margin-top: auto; flex-wrap: wrap; white-space: nowrap; }
    .kpi__delta { display: inline-flex; align-items: center; gap: 3px; font-size: 12.5px; font-weight: 600; padding: 3px 8px; border-radius: 99px;
      background: var(--soft); color: var(--muted); }
    .kpi__delta.is-good { color: #137a3a; background: #dcf5e3; }
    .kpi__delta.is-bad { color: #b3261e; background: #fdecea; }
    .kpi__vs { color: var(--muted); font-weight: 400; font-size: 12.5px; }
    .kpi--dark { background: #141414; color: #fff; grid-column: 1 / -1; }
    .kpi--dark strong { color: #ffd21f; font-size: 26px; }
    .kpi--dark .kpi__label, .kpi--dark .kpi__vs { color: rgb(255 255 255 / 0.65); }
    .kpi--dark .kpi__delta { background: rgb(255 255 255 / 0.12); color: #fff; }
    .kpi--dark .kpi__delta.is-good { color: #7ee2a0; background: rgb(126 226 160 / 0.14); }
    .kpi--dark .kpi__delta.is-bad { color: #ff9b93; background: rgb(255 155 147 / 0.14); }

    .st-card { background: var(--surface); border-radius: 22px; padding: 18px; min-width: 0; }
    .st-card p { margin: 0; }
    .st-card__head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap; margin-bottom: 18px; }
    .st-card__tools { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .st-card__title { margin: 0 0 2px; font-size: 16px; font-weight: 600; }
    .st-none { color: var(--muted); padding: 18px 0 4px; }

    .chart { position: relative; padding-left: 58px; }
    .chart__grid { position: absolute; inset: 0 0 26px 58px; pointer-events: none; }
    .chart__line { position: absolute; left: 0; right: 0; border-top: 1px solid var(--border); }
    .chart__line span { position: absolute; right: calc(100% + 8px); top: -8px; font-size: 11.5px; color: var(--muted); white-space: nowrap; }
    .chart__plot { position: relative; height: 260px; display: flex; align-items: stretch; gap: 2px; }
    .chart__col { position: relative; flex: 1; display: flex; align-items: flex-end; justify-content: center; min-width: 0; outline: none; cursor: default; }
    .chart__col:focus-visible { box-shadow: inset 0 0 0 2px #141414; border-radius: 4px; }
    .chart__bar { width: 100%; max-width: 36px; min-height: 0; background: #141414; border-radius: 4px 4px 0 0; transition: background 0.1s; }
    .chart__col:hover .chart__bar, .chart__bar.is-on { background: #ffd21f; box-shadow: inset 0 0 0 1px #c9a400; }
    .chart__tip { position: absolute; top: 4px; left: 50%; transform: translateX(-50%); z-index: 2; background: #141414; color: #fff;
      border-radius: 12px; padding: 10px 12px; font-size: 12.5px; display: flex; flex-direction: column; gap: 2px; white-space: nowrap;
      pointer-events: none; box-shadow: 0 8px 24px rgb(0 0 0 / 0.18); }
    .chart__tip.is-right { left: auto; right: 0; transform: none; }
    .chart__tip.is-left { left: 0; transform: none; }
    .chart__tip b { font-weight: 600; color: #ffd21f; }
    .chart__axis { display: flex; gap: 2px; height: 26px; align-items: flex-end; }
    .chart__axis span { flex: 1; min-width: 0; font-size: 11.5px; color: var(--muted); white-space: nowrap; overflow: visible; }

    .st-grid { display: grid; gap: 16px; }
    .hbars { list-style: none; margin: 16px 0 0; padding: 0; display: flex; flex-direction: column; gap: 12px; }
    .hbars li { display: grid; grid-template-columns: 96px minmax(0, 1fr); gap: 4px 12px; align-items: center; }
    .hbars__name { font-size: 14px; }
    .hbars__track { height: 12px; border-radius: 99px; background: var(--soft); overflow: hidden; }
    .hbars__fill { display: block; height: 100%; background: #141414; border-radius: 99px; min-width: 4px; }
    .hbars__val { grid-column: 2; font-size: 13px; display: flex; gap: 6px; white-space: nowrap; }
    .share { display: inline-flex; align-items: center; gap: 10px; }
    .share__track { width: 70px; height: 6px; border-radius: 99px; background: var(--soft); overflow: hidden; }
    .share__track span { display: block; height: 100%; background: #141414; border-radius: inherit; }
    .hbars__val b { font-weight: 600; }

    .wd { display: grid; grid-template-columns: repeat(7, 1fr); gap: 8px; margin-top: 16px; height: 190px; }
    .wd__col { display: flex; flex-direction: column; align-items: center; gap: 6px; min-width: 0; }
    .wd__n { font-size: 12.5px; color: var(--muted); }
    .wd__track { flex: 1; width: 100%; max-width: 40px; display: flex; align-items: flex-end; }
    .wd__bar { width: 100%; background: #d9d9de; border-radius: 4px 4px 0 0; min-height: 2px; }
    .wd__bar.is-top { background: #141414; }
    .wd__day { font-size: 13px; font-weight: 500; }

    .sts { list-style: none; margin: 14px 0 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
    .sts li { display: flex; align-items: center; gap: 10px; font-size: 14px; }
    .sts__name { flex: 1; }
    .sts b { font-weight: 600; }
    .sts__pct { width: 40px; text-align: right; }
    .sts__dot { width: 12px; height: 12px; border-radius: 4px; background: #d9d9de; flex: none; }
    .sts__dot.is-completed { background: #141414; }
    .sts__dot.is-pending { background: #ffd21f; }
    .sts__dot.is-cancelled { background: #e46a5e; }
    .sts__dot.is-expired { background: repeating-linear-gradient(45deg, #b9b9c0 0 2px, #fff 2px 4px); border: 1px solid #b9b9c0; }
    .st-mini { list-style: none; margin: 16px 0 0; padding: 14px 0 0; border-top: 1px solid var(--border); display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .st-mini li { display: flex; flex-direction: column; gap: 2px; }
    .st-mini b { font-size: 17px; font-weight: 600; }

    .st-table { overflow-x: auto; margin-top: 12px; }
    .st-table--scroll { max-height: 320px; overflow-y: auto; margin-top: 0; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    th { text-align: left; font-size: 12px; font-weight: 500; color: var(--muted); text-transform: uppercase; letter-spacing: 0.04em; padding: 10px 12px;
      background: var(--soft); white-space: nowrap; position: sticky; top: 0; }
    td { padding: 12px; border-top: 1px solid var(--border); white-space: nowrap; }
    td strong { font-weight: 500; }
    th:first-child { border-radius: 10px 0 0 10px; }
    th:last-child { border-radius: 0 10px 10px 0; }

    @media (min-width: 760px) {
      .st-grid { grid-template-columns: 1fr 1fr; }
      .hbars li { grid-template-columns: 92px minmax(0, 1fr) 150px; }
      .hbars__val { grid-column: 3; justify-content: flex-end; }
      .st-card { padding: 22px 24px; }
    }
    @media (min-width: 1100px) {
      .st-kpis { grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 14px; }
      .kpi--dark { grid-column: span 2; }
      .kpi:not(.kpi--dark) strong { font-size: 17px; }
      .chart__plot { height: 300px; }
    }
    @media (max-width: 600px) {
      .chart { padding-left: 46px; }
      .chart__grid { left: 46px; }
      .chart__plot { height: 200px; }
    }
  `,
})
export class AdminAnalyticsPanel {
  protected store = inject(AdminStore);
  protected readonly periods = ANALYTICS_PERIODS;
  protected readonly periodLabels = PERIOD_LABELS;
  protected readonly metrics = METRICS;
  protected metric = signal<Metric>('turnover');
  protected hover = signal(-1);
  protected table = signal(false);
  protected a = this.store.analytics;
  private narrow = typeof matchMedia !== 'undefined' && matchMedia('(max-width: 600px)').matches;

  protected metricLabel = computed(() => METRICS.find((m) => m.id === this.metric())!.label);
  protected range = computed(() => {
    const a = this.a();
    if (!a) return '';
    const d = (iso: string) => `${Number(iso.slice(8, 10))}.${iso.slice(5, 7)}.${iso.slice(0, 4)}`;
    return `${d(a.from)} – ${d(a.to)}`;
  });

  private fmt(v: number) {
    return this.metric() === 'bookings' ? formatNumber(v) : short(v);
  }

  private top = computed(() => niceMax(Math.max(0, ...(this.a()?.series ?? []).map((p) => p[this.metric()]))));
  protected ticks = computed(() => [0, 0.25, 0.5, 0.75, 1].map((f) => ({ at: f * 100, label: this.fmt(this.top() * f) })));
  protected bars = computed(() =>
    (this.a()?.series ?? []).map((p) => ({
      ...p,
      h: (p[this.metric()] / this.top()) * 100,
      range: p.start === p.end || (this.a()?.days ?? 0) > 120 ? p.label : `${p.label} – ${Number(p.end.slice(8, 10))}.${p.end.slice(5, 7)}`,
      text: this.metric() === 'bookings' ? `${p.bookings} bron` : formatSum(p[this.metric()]),
    })),
  );
  protected labelEvery = computed(() => {
    const n = this.bars().length;
    return Math.max(1, Math.ceil(n / (this.narrow ? 4 : 12)));
  });
  protected chartSummary = computed(() => {
    const b = this.bars();
    if (!b.length) return '';
    const best = b.reduce((m, p) => (p[this.metric()] > m[this.metric()] ? p : m), b[0]);
    return `${this.metricLabel()} ustunli grafigi, ${b.length} ta davr. Eng yuqori: ${best.range}, ${best.text}.`;
  });

  protected kpis = computed(() => {
    const a = this.a();
    if (!a) return [];
    const t = a.totals;
    const p = a.previous;
    const delta = (k: keyof AnalyticsTotals) => (p[k] ? Math.round(((t[k] - p[k]) / p[k]) * 100) : null);
    const item = (label: string, value: string, k: keyof AnalyticsTotals, lowerIsBetter = false) => {
      const d = delta(k);
      return { label, value, delta: d, good: d === null || d === 0 ? null : lowerIsBetter ? d < 0 : d > 0 };
    };
    return [
      item('Aylanma', formatSum(t.turnover), 'turnover'),
      item('Xizmat haqi', money(t.commission), 'commission'),
      item('To‘langan bronlar', `${formatNumber(t.bookings)} ta`, 'bookings'),
      item('O‘rtacha chek', money(t.avgCheck), 'avgCheck'),
      item('Yangi mijozlar', formatNumber(t.newUsers), 'newUsers'),
    ];
  });

  protected regions = computed(() => {
    const a = this.a();
    if (!a) return [];
    const max = Math.max(1, ...a.regions.map((r) => r.turnover));
    return a.regions.map((r) => ({
      id: r.region,
      name: this.regionName(r.region),
      bookings: r.bookings,
      short: short(r.turnover),
      w: (r.turnover / max) * 100,
      share: this.share(r.turnover),
    }));
  });

  protected methods = computed(() => {
    const a = this.a();
    if (!a) return [];
    const total = Object.values(a.methods).reduce((s, n) => s + n, 0);
    if (!total) return [];
    const max = Math.max(...Object.values(a.methods));
    return (Object.keys(a.methods) as PaymentMethod[])
      .map((id) => ({ id, name: METHOD_LABELS[id], n: a.methods[id], w: (a.methods[id] / max) * 100, share: Math.round((a.methods[id] / total) * 100) }))
      .sort((x, y) => y.n - x.n);
  });

  protected weekdays = computed(() => {
    const w = this.a()?.weekdays ?? [];
    const max = Math.max(1, ...w);
    return w.map((n, i) => ({ day: WEEKDAYS[i], n, h: (n / max) * 100, top: n === max && n > 0 }));
  });
  protected weekdaySummary = computed(() => this.weekdays().map((w) => `${w.day} ${w.n}`).join(', '));

  protected statusTotal = computed(() => Object.values(this.a()?.statuses ?? {}).reduce((s, n) => s + n, 0));
  protected statuses = computed(() => {
    const s = this.a()?.statuses;
    if (!s) return [];
    const total = Math.max(1, this.statusTotal());
    return (Object.keys(STATUS_LABELS) as BookingStatus[]).map((id) => ({ id, label: STATUS_LABELS[id], n: s[id], share: Math.round((s[id] / total) * 100) }));
  });

  decimal(v: number) {
    return String(v).replace('.', ',');
  }

  regionName(id: string) {
    return REGION_NAMES[id as RegionId] ?? id;
  }

  share(v: number) {
    const t = this.a()?.totals.turnover ?? 0;
    return t ? Math.round((v / t) * 100) : 0;
  }
}


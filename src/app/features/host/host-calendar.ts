import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HostStore } from '../../core/state/host.store';
import { ToastStore } from '../../core/state/toast.store';
import { isWeekendNight } from '../../core/state/dacha.store';
import { SPECIAL_MAX, SPECIAL_MIN, nightPrice } from '../../core/pricing';
import { addDays, formatSum, parseIso, toIso, todayIso } from '../../core/util/format';
import { Icon } from '../../shared/icon';
import { RangePipe, SumPipe, PhotoPipe } from '../../shared/pipes';

const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const WEEKDAYS = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];

type DayState = 'past' | 'booked' | 'blocked' | 'free';

interface Day {
  iso: string;
  num: number;
  state: DayState;
  weekend: boolean;
  guest?: string;
  /** Percent off set by the host. */
  deal: number;
  /** Host's own (holiday) price, so‘m; 0 when none. */
  special: number;
}

type Tool = 'close' | 'deal' | 'price';
const DEAL_STEPS = [10, 15, 20, 25, 30, 40, 50];

/** Host calendar: booked nights are fixed, free nights can be closed by hand. */
@Component({
  selector: 'app-host-calendar',
  imports: [PhotoPipe, RouterLink, Icon, RangePipe, SumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page page--tabs hcal">
      <a class="back-link" routerLink="/host" [queryParams]="{ tab: 'calendar' }"><app-icon name="chevron-left" [size]="18" /> Kalendarlar</a>
      @if (dacha(); as d) {
        <header class="page-head hcal__head">
          <div>
            <h1 class="h1">Kalendar</h1>
            <p class="muted">{{ d.name }} · {{ tool() === 'deal' ? 'chegirma qo‘yiladigan kunlarni belgilang' : tool() === 'price' ? 'bayram narxi qo‘yiladigan kunlarni belgilang' : 'bo‘sh kunni bosib yoping, qayta bossangiz ochiladi' }}</p>
            <div class="hcal__tools" role="radiogroup" aria-label="Kalendar rejimi">
              <button type="button" role="radio" class="hcal__tool" [class.is-on]="tool() === 'close'" [attr.aria-checked]="tool() === 'close'" (click)="setTool('close')">
                <app-icon name="calendar" [size]="16" /> Kunlarni yopish
              </button>
              <button type="button" role="radio" class="hcal__tool" [class.is-on]="tool() === 'deal'" [attr.aria-checked]="tool() === 'deal'" (click)="setTool('deal')">
                <app-icon name="percent" [size]="16" /> Chegirma
              </button>
              <button type="button" role="radio" class="hcal__tool" [class.is-on]="tool() === 'price'" [attr.aria-checked]="tool() === 'price'" (click)="setTool('price')">
                <app-icon name="sparkles" [size]="16" /> Bayram narxi
              </button>
            </div>
          </div>
          <div class="hcal__nav">
            <button type="button" class="icon-btn" aria-label="Oldingi oy" [disabled]="offset() === 0" (click)="offset.set(offset() - 1)">
              <app-icon name="chevron-left" />
            </button>
            <button type="button" class="btn btn--outline btn--sm" [disabled]="offset() === 0" (click)="offset.set(0)">Bugun</button>
            <button type="button" class="icon-btn" aria-label="Keyingi oy" [disabled]="offset() >= 10" (click)="offset.set(offset() + 1)">
              <app-icon name="chevron-right" />
            </button>
          </div>
        </header>

        <div class="hcal__layout">
          <div class="hcal__months">
            @for (m of months(); track m.title; let i = $index) {
              <section class="cal" [class.cal--second]="i === 1" [attr.aria-label]="m.title">
                <h2 class="cal__title" aria-live="polite">{{ m.title }}</h2>
                <div class="cal__grid" role="grid" [attr.aria-label]="m.title">
                  @for (w of weekdays; track w) { <span class="cal__wd" role="columnheader">{{ w }}</span> }
                  @for (day of m.days; track $index) {
                    @if (day) {
                      <button type="button" [class]="'cal__day is-' + day.state" [class.is-weekend]="day.weekend" [class.is-today]="day.iso === today"
                        [class.has-deal]="day.deal && day.state === 'free'" [class.is-picked]="picked().includes(day.iso)"
                        [class.has-special]="day.special && day.state === 'free'"
                        [disabled]="day.state === 'past' || day.state === 'booked' || (tool() !== 'close' && day.state === 'blocked')" (click)="tap(day)"
                        [attr.aria-pressed]="tool() !== 'close' ? picked().includes(day.iso) : day.state === 'blocked'" [attr.aria-label]="label(day, m.month)" [title]="label(day, m.month)">
                        @if (day.deal && day.state === 'free') { <span class="cal__deal">−{{ day.deal }}%</span> }
                        @else if (day.special && day.state === 'free') { <span class="cal__special" aria-hidden="true">★</span> }
                        <span class="cal__num">{{ day.num }}</span>
                        <span class="cal__sub">{{ sub(day) }}</span>
                      </button>
                    } @else {
                      <span aria-hidden="true"></span>
                    }
                  }
                </div>
              </section>
            }
          </div>

          <aside class="hcal__side">
            <div class="hcal__card">
              <img [src]="d.photos[0] | photo: 200" alt="" />
              <div>
                <p class="hcal__name">{{ d.name }}</p>
                <p class="meta">Ish kunlari: {{ d.pricePerNight | sum }}</p>
                <p class="meta">Juma, shanba: {{ d.weekendPrice | sum }}</p>
              </div>
            </div>

            @if (tool() === 'deal') {
              <section class="deal-box" aria-labelledby="deal-h">
                <h3 class="hcal__sub" id="deal-h">Chegirma</h3>
                @if (picked().length) {
                  <p class="meta">{{ picked().length }} kun tanlandi. Chegirma miqdori:</p>
                  <div class="deal-box__steps" role="radiogroup" aria-label="Chegirma foizi">
                    @for (p of steps; track p) {
                      <button type="button" role="radio" class="chip chip--sm" [class.is-active]="pct() === p" [attr.aria-checked]="pct() === p" (click)="pct.set(p)">−{{ p }}%</button>
                    }
                  </div>
                  @if (preview(); as pv) {
                    <p class="deal-box__preview">Ish kuni: <s>{{ d.pricePerNight | sum }}</s> → <strong>{{ pv.weekday | sum }}</strong><br />
                      Juma, shanba: <s>{{ d.weekendPrice | sum }}</s> → <strong>{{ pv.weekend | sum }}</strong></p>
                  }
                  <div class="deal-box__actions">
                    <button type="button" class="btn btn--primary" [disabled]="saving()" (click)="applyDeal()">Chegirma qo‘yish</button>
                    @if (pickedHaveDeal()) {
                      <button type="button" class="btn btn--outline" [disabled]="saving()" (click)="removeDeal()">Olib tashlash</button>
                    }
                    <button type="button" class="link-btn meta" (click)="picked.set([])">Tanlovni bekor qilish</button>
                  </div>
                } @else {
                  <p class="meta">Bo‘sh qolishi mumkin bo‘lgan kunlarni kalendarda belgilang. Chegirmali kunlar qidiruvda qizil belgi bilan ko‘rinadi va “Chegirmalar” bo‘limiga chiqadi.</p>
                }
                @if (dealList().length) {
                  <ul class="deal-box__list">
                    @for (x of dealList(); track x.day) {
                      <li><span>{{ x.label }}</span><strong>−{{ x.pct }}%</strong></li>
                    }
                  </ul>
                }
              </section>
            }

            @if (tool() === 'price') {
              <section class="deal-box" aria-labelledby="price-h">
                <h3 class="hcal__sub" id="price-h">Bayram narxi</h3>
                @if (picked().length) {
                  <p class="meta">{{ picked().length }} kun tanlandi. Shu kunlar uchun bir kecha narxi:</p>
                  <label class="field">
                    <span class="field__label field__label--sm">Narx, so‘m</span>
                    <input class="input" name="special" inputmode="numeric" [value]="fmtMoney(special())" (input)="special.set(money($event))" />
                  </label>
                  <div class="deal-box__steps" role="group" aria-label="Tez tanlash">
                    @for (k of specialSteps; track k) {
                      <button type="button" class="chip chip--sm" [class.is-active]="special() === up(d.weekendPrice, k)" (click)="special.set(up(d.weekendPrice, k))">×{{ k }}</button>
                    }
                  </div>
                  <p class="meta">Odatiy dam olish kuni narxi: {{ d.weekendPrice | sum }}</p>
                  <div class="deal-box__actions">
                    <button type="button" class="btn btn--primary" [disabled]="saving() || !specialOk()" (click)="applyPrice()">Narx qo‘yish</button>
                    @if (pickedHaveSpecial()) {
                      <button type="button" class="btn btn--outline" [disabled]="saving()" (click)="removePrice()">Olib tashlash</button>
                    }
                    <button type="button" class="link-btn meta" (click)="picked.set([])">Tanlovni bekor qilish</button>
                  </div>
                  @if (!specialOk()) { <p class="meta">Narx {{ minSpecial | sum }} dan {{ maxSpecial | sum }} gacha bo‘lsin</p> }
                } @else {
                  <p class="meta">Yangi yil, Navro‘z, 8-mart kabi talab yuqori kunlarni belgilang va ularga alohida narx qo‘ying. Mehmon kalendarda shu narxni ko‘radi.</p>
                }
                @if (specialList().length) {
                  <ul class="deal-box__list">
                    @for (x of specialList(); track x.day) {
                      <li><span>{{ x.label }}</span><strong>{{ x.price | sum }}</strong></li>
                    }
                  </ul>
                }
              </section>
            }

            <ul class="hcal__stats">
              <li><strong>{{ stats().booked }}</strong><span class="meta">band kecha</span></li>
              <li><strong>{{ stats().blocked }}</strong><span class="meta">siz yopgan</span></li>
              <li><strong>{{ stats().free }}</strong><span class="meta">bo‘sh</span></li>
            </ul>
            <p class="meta hcal__period">{{ periodLabel() }} bo‘yicha · daromad: <strong>{{ stats().income | sum }}</strong></p>

            <ul class="cal__legend">
              <li><span class="dot dot--free"></span> Bo‘sh — narx ming so‘mda</li>
              <li><span class="dot dot--booked"></span> Bron qilingan</li>
              <li><span class="dot dot--blocked"></span> Siz yopgansiz</li>
              <li><span class="dot dot--deal"></span> Chegirma</li>
            </ul>

            <h3 class="hcal__sub">Shu dacha bronlari</h3>
            @if (bookings().length) {
              <ul class="hcal__list">
                @for (b of bookings(); track b.booking.id) {
                  <li>
                    <span class="avatar-sm" aria-hidden="true">{{ b.guestName.charAt(0).toUpperCase() }}</span>
                    <span class="hcal__who">
                      <strong>{{ b.guestName }}</strong>
                      <span class="meta">{{ b.booking.checkIn | range: b.booking.checkOut }} · {{ b.booking.guests }} mehmon</span>
                    </span>
                    <button type="button" class="link-btn meta" (click)="jump(b.booking.checkIn)">Ko‘rish</button>
                  </li>
                }
              </ul>
            } @else {
              <p class="meta">Kelayotgan bron yo‘q.</p>
            }
          </aside>
        </div>
      } @else if (host.loaded()) {
        <div class="empty"><h2 class="h3">E’lon topilmadi</h2><a class="btn btn--primary" routerLink="/host">Kabinetga qaytish</a></div>
      }
    </main>
  `,
  styles: `
    .hcal__head { display: flex; align-items: flex-end; justify-content: space-between; gap: 16px; flex-wrap: wrap; }
    .hcal__head .muted { margin: 4px 0 0; }
    .hcal__nav { display: flex; align-items: center; gap: 8px; }
    .hcal__nav .icon-btn { background: var(--surface); }
    .hcal__layout { display: grid; gap: 16px; margin-top: 18px; align-items: start; }
    .hcal__months { display: grid; gap: 16px; min-width: 0; }
    .cal { background: var(--surface); border-radius: var(--r-card); padding: 16px; min-width: 0; }
    .cal--second { display: none; }
    .cal__title { font-size: 17px; font-weight: 500; margin: 0 0 12px; text-align: center; }
    .cal__grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
    .cal__wd { text-align: center; font-size: 12px; color: var(--muted); padding: 4px 0; }
    .cal__day { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; aspect-ratio: 1;
      border-radius: 14px; border: 1px solid var(--border); background: var(--surface); color: var(--text); padding: 0; min-width: 0; cursor: pointer;
      transition: border-color 0.12s, transform 0.12s; }
    .cal__num { font-size: 15px; font-weight: 500; }
    .cal__sub { font-size: 10.5px; color: var(--muted); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 2px; }
    .cal__day.is-weekend.is-free { background: #fff8d6; border-color: #f3e3a0; }
    .cal__day.is-weekend .cal__sub { color: var(--text); }
    .cal__day.is-today { box-shadow: inset 0 0 0 2px #141414; }
    .cal__day.is-past { opacity: 0.35; border-color: transparent; cursor: default; }
    .cal__day.is-booked { background: #141414; color: #fff; border-color: #141414; cursor: default; }
    .cal__day.is-booked .cal__sub { color: #ffd21f; }
    .cal__day.is-blocked { background: repeating-linear-gradient(-45deg, var(--soft) 0 6px, var(--surface) 6px 12px); }
    .cal__day.is-blocked .cal__num { text-decoration: line-through; color: var(--muted); }
    .cal__day:not(:disabled):hover { border-color: var(--text); transform: translateY(-1px); }
    .cal__legend { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 10px 16px; font-size: 13px; color: var(--muted); }
    .cal__legend li { display: flex; align-items: center; gap: 6px; }
    .dot { width: 14px; height: 14px; border-radius: 4px; border: 1px solid var(--border); }
    .dot--booked { background: #141414; border-color: #141414; }
    .dot--blocked { background: repeating-linear-gradient(-45deg, var(--soft) 0 3px, var(--surface) 3px 6px); }
    .dot--deal { background: var(--deal); border-color: #e0b400; }
    .cal__day { position: relative; }
    .cal__deal { position: absolute; top: 3px; right: 3px; padding: 0 4px; border-radius: 6px; background: var(--deal); color: var(--deal-ink); font-size: 9.5px; font-weight: 600; line-height: 15px; }
    .cal__day.has-deal .cal__sub { color: var(--deal-text); font-weight: 600; }
    .cal__day.is-picked { border-color: #e0b400; box-shadow: inset 0 0 0 2px #e0b400; background: var(--deal-soft); }
    .hcal__tools { display: inline-flex; gap: 4px; margin-top: 12px; padding: 4px; border-radius: 999px; background: var(--surface); border: 1px solid var(--border); }
    .hcal__tool { display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 14px; border: 0; border-radius: 999px; background: none; color: var(--text); font: inherit; font-size: 14px; }
    .hcal__tool.is-on { background: var(--ink); color: var(--on-ink); }
    .deal-box { display: flex; flex-direction: column; gap: 10px; padding: 14px; border-radius: 18px; background: #fff6f5; border: 1px solid #ffd9d5; }
    .deal-box__steps { display: flex; flex-wrap: wrap; gap: 6px; }
    .chip--sm { height: 34px; padding: 0 12px; font-size: 13.5px; }
    .deal-box__preview { font-size: 13.5px; line-height: 1.6; }
    .deal-box__preview strong { color: var(--deal-text); }
    .deal-box__actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
    .deal-box__actions .btn { height: 42px; }
    .deal-box__list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; font-size: 13.5px; }
    .deal-box__list li { display: flex; justify-content: space-between; }
    .deal-box__list strong { color: var(--deal-text); }

    .hcal__side { background: var(--surface); border-radius: var(--r-card); padding: 18px; display: flex; flex-direction: column; gap: 16px; }
    .hcal__side p { margin: 0; }
    .hcal__card { display: flex; gap: 12px; align-items: center; }
    .hcal__card img { width: 64px; height: 64px; border-radius: 16px; object-fit: cover; background: var(--soft); flex: none; }
    .hcal__name { font-weight: 500; }
    .hcal__stats { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
    .hcal__stats li { background: var(--soft); border-radius: 16px; padding: 12px; display: flex; flex-direction: column; gap: 2px; }
    .hcal__stats li:first-child { background: #141414; color: #fff; }
    .hcal__stats li:first-child strong { color: #ffd21f; }
    .hcal__stats li:first-child .meta { color: rgb(255 255 255 / 0.65); }
    .hcal__stats strong { font-size: 22px; font-weight: 600; }
    .hcal__period strong { color: var(--text); font-weight: 600; }
    .hcal__sub { margin: 4px 0 0; font-size: 15px; font-weight: 500; }
    .hcal__list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
    .hcal__list li { display: flex; align-items: center; gap: 10px; }
    .hcal__who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .hcal__who strong { font-weight: 500; }
    .btn--sm { height: 38px; padding: 0 16px; font-size: 14px; }

    @media (min-width: 960px) {
      .cal { padding: 22px; }
      .cal__grid { gap: 6px; }
      .cal__day { aspect-ratio: 1.15; }
      .cal__num { font-size: 16px; }
      .cal__sub { font-size: 11.5px; }
    }
    @media (min-width: 1100px) {
      .hcal__layout { grid-template-columns: minmax(0, 1fr) 340px; gap: 24px; }
      .hcal__side { position: sticky; top: 96px; }
    }
    @media (min-width: 1280px) {
      .hcal__months { grid-template-columns: 1fr 1fr; }
      .cal--second { display: block; }
    }
  `,
})
export class HostCalendar {
  readonly id = input.required<string>();
  protected host = inject(HostStore);
  private toast = inject(ToastStore);
  protected readonly weekdays = WEEKDAYS;
  protected offset = signal(0);
  protected blocks = signal<string[]>([]);
  protected dacha = computed(() => this.host.byId(this.id()));

  protected readonly today = todayIso();
  private monthAt(offset: number) {
    const t = parseIso(todayIso());
    return new Date(t.getFullYear(), t.getMonth() + offset, 1);
  }

  /** Night → guest name, for this dacha's bookings. */
  private booked = computed(() => {
    const map = new Map<string, string>();
    for (const hb of this.host.bookings()) {
      if (hb.booking.dachaId !== this.id()) continue;
      for (let d = hb.booking.checkIn; d < hb.booking.checkOut; d = addDays(d, 1)) map.set(d, hb.guestName);
    }
    return map;
  });

  private build(first: Date): (Day | null)[] {
    const lead = (first.getDay() + 6) % 7; // Monday first
    const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const today = todayIso();
    const blocked = new Set(this.blocks());
    const out: (Day | null)[] = Array(lead).fill(null);
    for (let n = 1; n <= count; n++) {
      const iso = toIso(new Date(first.getFullYear(), first.getMonth(), n));
      const guest = this.booked().get(iso);
      const state: DayState = iso < today ? 'past' : guest ? 'booked' : blocked.has(iso) ? 'blocked' : 'free';
      out.push({ iso, num: n, state, weekend: isWeekendNight(iso), guest, deal: this.dacha()?.deals?.[iso] ?? 0, special: this.dacha()?.prices?.[iso] ?? 0 });
    }
    return out;
  }

  /** The chosen month and the next one (shown side by side on wide screens). */
  protected months = computed(() =>
    [this.offset(), this.offset() + 1].map((o) => {
      const first = this.monthAt(o);
      return { month: first.getMonth(), title: `${MONTHS[first.getMonth()]} ${first.getFullYear()}`, days: this.build(first) };
    }),
  );
  protected periodLabel = computed(() => {
    const [a, b] = this.months();
    return `${MONTHS[a.month]}–${MONTHS[b.month]}`;
  });
  /** Nights from today on, over the two months shown. */
  protected stats = computed(() => {
    const d = this.dacha();
    let booked = 0, blocked = 0, free = 0, income = 0;
    for (const m of this.months())
      for (const day of m.days) {
        if (!day || day.state === 'past') continue;
        if (day.state === 'booked') {
          booked++;
          if (d) income += Math.round(nightPrice(d, day.iso) * (1 - this.host.rate()));
        } else if (day.state === 'blocked') blocked++;
        else free++;
      }
    return { booked, blocked, free, income };
  });
  protected bookings = computed(() =>
    this.host.upcoming().filter((b) => b.booking.dachaId === this.id()),
  );

  jump(iso: string) {
    const t = parseIso(todayIso());
    const d = parseIso(iso);
    this.offset.set(Math.max(0, Math.min(10, (d.getFullYear() - t.getFullYear()) * 12 + d.getMonth() - t.getMonth())));
  }

  constructor() {
    effect(() => {
      const id = this.id();
      this.host.blocks(id).then((b) => this.blocks.set(b));
    });
  }

  sub(day: Day): string {
    if (day.state === 'booked') return day.guest ?? '';
    if (day.state === 'blocked') return 'yopiq';
    const d = this.dacha();
    if (!d || day.state === 'past') return '';
    return String(Math.round(nightPrice(d, day.iso) / 1000));
  }

  protected tool = signal<Tool>('close');
  protected readonly steps = DEAL_STEPS;
  protected picked = signal<string[]>([]);
  protected pct = signal(15);
  protected saving = signal(false);
  protected pickedHaveDeal = computed(() => this.picked().some((iso) => this.dacha()?.deals?.[iso]));
  protected preview = computed(() => {
    const d = this.dacha();
    if (!d) return null;
    const off = (v: number) => Math.round((v * (100 - this.pct())) / 100 / 1000) * 1000;
    return { weekday: off(d.pricePerNight), weekend: off(d.weekendPrice) };
  });
  /** Upcoming discounted nights, for the list under the editor. */
  protected dealList = computed(() =>
    Object.entries(this.dacha()?.deals ?? {})
      .filter(([day]) => day >= this.today)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, pct]) => {
        const dt = parseIso(day);
        return { day, pct, label: `${dt.getDate()} ${MONTHS[dt.getMonth()]}` };
      }),
  );

  setTool(t: Tool) {
    this.tool.set(t);
    this.picked.set([]);
    if (t === 'price' && !this.special()) this.special.set(this.up(this.dacha()?.weekendPrice ?? 0, 1.5));
  }

  tap(day: Day) {
    if (this.tool() === 'close') {
      this.toggle(day);
      return;
    }
    const list = this.picked();
    this.picked.set(list.includes(day.iso) ? list.filter((x) => x !== day.iso) : [...list, day.iso]);
  }

  protected special = signal(0);
  protected readonly specialSteps = [1.5, 2];
  protected readonly minSpecial = SPECIAL_MIN;
  protected readonly maxSpecial = SPECIAL_MAX;
  protected specialOk = computed(() => this.special() >= SPECIAL_MIN && this.special() <= SPECIAL_MAX);
  protected pickedHaveSpecial = computed(() => this.picked().some((iso) => this.dacha()?.prices?.[iso]));
  protected specialList = computed(() =>
    Object.entries(this.dacha()?.prices ?? {})
      .filter(([day]) => day >= this.today)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([day, price]) => {
        const dt = parseIso(day);
        return { day, price, label: `${dt.getDate()} ${MONTHS[dt.getMonth()]}` };
      }),
  );

  up(v: number, k: number) {
    return Math.round((v * k) / 100_000) * 100_000;
  }

  fmtMoney(v: number) {
    return v ? formatSum(v, false) : '';
  }

  money(e: Event): number {
    const el = e.target as HTMLInputElement;
    const v = Math.min(SPECIAL_MAX, Number(el.value.replace(/\D/g, '')) || 0);
    el.value = v ? formatSum(v, false) : '';
    return v;
  }

  async applyPrice() {
    const v = this.special();
    await this.savePrices((prices) => {
      for (const iso of this.picked()) prices[iso] = v;
    }, `Bayram narxi qo‘yildi: ${formatSum(v)}`);
  }

  async removePrice() {
    await this.savePrices((prices) => {
      for (const iso of this.picked()) delete prices[iso];
    }, 'Bayram narxi olib tashlandi');
  }

  private async savePrices(change: (prices: Record<string, number>) => void, done: string) {
    const prices = { ...(this.dacha()?.prices ?? {}) };
    change(prices);
    this.saving.set(true);
    try {
      await this.host.setPrices(this.id(), prices);
      this.picked.set([]);
      this.toast.show(done);
    } catch (err) {
      this.toast.show((err as Error).message);
    } finally {
      this.saving.set(false);
    }
  }

  async applyDeal() {
    await this.saveDeals((deals) => {
      for (const iso of this.picked()) deals[iso] = this.pct();
    }, `Chegirma qo‘yildi: −${this.pct()}%`);
  }

  async removeDeal() {
    await this.saveDeals((deals) => {
      for (const iso of this.picked()) delete deals[iso];
    }, 'Chegirma olib tashlandi');
  }

  private async saveDeals(change: (deals: Record<string, number>) => void, done: string) {
    const deals = { ...(this.dacha()?.deals ?? {}) };
    change(deals);
    this.saving.set(true);
    try {
      await this.host.setDeals(this.id(), deals);
      this.picked.set([]);
      this.toast.show(done);
    } catch (err) {
      this.toast.show((err as Error).message);
    } finally {
      this.saving.set(false);
    }
  }

  label(day: Day, month: number): string {
    const base = `${day.num} ${MONTHS[month]}`;
    switch (day.state) {
      case 'booked': return `${base}: bron qilingan (${day.guest})`;
      case 'blocked': return `${base}: yopiq, ochish uchun bosing`;
      case 'past': return `${base}: o‘tgan kun`;
      default: return `${base}: bo‘sh${day.special ? `, bayram narxi ${formatSum(day.special)}` : ''}${day.deal ? `, −${day.deal}% chegirma` : ''}${this.tool() !== 'close' ? ', tanlash uchun bosing' : ', yopish uchun bosing'}`;
    }
  }

  async toggle(day: Day) {
    const list = this.blocks();
    const next = day.state === 'blocked' ? list.filter((d) => d !== day.iso) : [...list, day.iso];
    this.blocks.set(next);
    try {
      await this.host.setBlocks(this.id(), next);
    } catch (err) {
      this.blocks.set(list);
      this.toast.show((err as Error).message);
    }
  }
}

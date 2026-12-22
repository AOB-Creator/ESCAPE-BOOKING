import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HostStore } from '../../core/state/host.store';
import { ToastStore } from '../../core/state/toast.store';
import { isWeekendNight } from '../../core/state/dacha.store';
import { addDays, parseIso, toIso, todayIso } from '../../core/util/format';
import { Icon } from '../../shared/icon';

const MONTHS = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const WEEKDAYS = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];

type DayState = 'past' | 'booked' | 'blocked' | 'free';

interface Day {
  iso: string;
  num: number;
  state: DayState;
  weekend: boolean;
  guest?: string;
}

/** Host calendar: booked nights are fixed, free nights can be closed by hand. */
@Component({
  selector: 'app-host-calendar',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page page--tabs page--narrow">
      <a class="back-link" routerLink="/host"><app-icon name="chevron-left" [size]="18" /> Kabinet</a>
      @if (dacha(); as d) {
        <header class="page-head">
          <h1 class="h1">Kalendar</h1>
          <p class="muted">{{ d.name }}</p>
        </header>

        <div class="cal">
          <div class="cal__head">
            <button type="button" class="icon-btn" aria-label="Oldingi oy" [disabled]="offset() === 0" (click)="offset.set(offset() - 1)">
              <app-icon name="chevron-left" />
            </button>
            <h2 class="cal__title" aria-live="polite">{{ title() }}</h2>
            <button type="button" class="icon-btn" aria-label="Keyingi oy" [disabled]="offset() >= 11" (click)="offset.set(offset() + 1)">
              <app-icon name="chevron-right" />
            </button>
          </div>
          <div class="cal__grid" role="grid" [attr.aria-label]="title()">
            @for (w of weekdays; track w) { <span class="cal__wd" role="columnheader">{{ w }}</span> }
            @for (day of days(); track $index) {
              @if (day) {
                <button type="button" class="cal__day" [class]="'cal__day is-' + day.state" [class.is-weekend]="day.weekend"
                  [disabled]="day.state === 'past' || day.state === 'booked'" (click)="toggle(day)"
                  [attr.aria-pressed]="day.state === 'blocked'" [attr.aria-label]="label(day)" [title]="label(day)">
                  <span class="cal__num">{{ day.num }}</span>
                  <span class="cal__sub">{{ sub(day) }}</span>
                </button>
              } @else {
                <span aria-hidden="true"></span>
              }
            }
          </div>
          <ul class="cal__legend">
            <li><span class="dot dot--free"></span> Bo‘sh</li>
            <li><span class="dot dot--booked"></span> Bron qilingan</li>
            <li><span class="dot dot--blocked"></span> Siz yopgansiz</li>
          </ul>
        </div>
        <p class="meta note">Bo‘sh kunni bosib yoping (masalan, o‘zingiz dam olsangiz yoki boshqa joyda ijaraga bergan bo‘lsangiz). Qayta bossangiz ochiladi. Raqamlar — kechaning narxi (ming so‘m).</p>
      } @else if (host.loaded()) {
        <div class="empty"><h2 class="h3">E’lon topilmadi</h2><a class="btn btn--primary" routerLink="/host">Kabinetga qaytish</a></div>
      }
    </main>
  `,
  styles: `
    .page-head .muted { margin: 4px 0 0; }
    .cal { background: var(--surface); border-radius: var(--r-card); padding: 16px; margin-top: 16px; }
    .cal__head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
    .cal__title { font-size: 17px; font-weight: 500; margin: 0; }
    .cal__grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
    .cal__wd { text-align: center; font-size: 12px; color: var(--muted); padding: 4px 0; }
    .cal__day { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 1px; aspect-ratio: 1;
      border-radius: 14px; border: 1px solid var(--border); background: var(--surface); color: var(--text); padding: 0; min-width: 0; }
    .cal__num { font-size: 15px; }
    .cal__sub { font-size: 10.5px; color: var(--muted); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 0 2px; }
    .cal__day.is-weekend .cal__sub { color: var(--text); }
    .cal__day.is-past { opacity: 0.35; border-color: transparent; }
    .cal__day.is-booked { background: var(--ink); color: var(--on-ink); border-color: var(--ink); cursor: default; }
    .cal__day.is-booked .cal__sub { color: var(--on-ink); opacity: 0.75; }
    .cal__day.is-blocked { background: repeating-linear-gradient(-45deg, var(--soft) 0 6px, var(--surface) 6px 12px); }
    .cal__day.is-blocked .cal__num { text-decoration: line-through; color: var(--muted); }
    .cal__day:not(:disabled):hover { border-color: var(--text); }
    .cal__legend { display: flex; flex-wrap: wrap; gap: 16px; margin-top: 14px; font-size: 13px; color: var(--muted); }
    .cal__legend li { display: flex; align-items: center; gap: 6px; }
    .dot { width: 14px; height: 14px; border-radius: 4px; border: 1px solid var(--border); }
    .dot--booked { background: var(--ink); border-color: var(--ink); }
    .dot--blocked { background: repeating-linear-gradient(-45deg, var(--soft) 0 3px, var(--surface) 3px 6px); }
    @media (min-width: 960px) { .cal { padding: 24px; } .cal__grid { gap: 8px; } .cal__day { aspect-ratio: 1.25; } .cal__num { font-size: 16px; } }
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

  private month = computed(() => {
    const t = parseIso(todayIso());
    return new Date(t.getFullYear(), t.getMonth() + this.offset(), 1);
  });
  protected title = computed(() => `${MONTHS[this.month().getMonth()]} ${this.month().getFullYear()}`);

  /** Night → guest name, for this dacha's bookings. */
  private booked = computed(() => {
    const map = new Map<string, string>();
    for (const hb of this.host.bookings()) {
      if (hb.booking.dachaId !== this.id()) continue;
      for (let d = hb.booking.checkIn; d < hb.booking.checkOut; d = addDays(d, 1)) map.set(d, hb.guestName);
    }
    return map;
  });

  protected days = computed<(Day | null)[]>(() => {
    const first = this.month();
    const lead = (first.getDay() + 6) % 7; // Monday first
    const count = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
    const today = todayIso();
    const blocked = new Set(this.blocks());
    const out: (Day | null)[] = Array(lead).fill(null);
    for (let n = 1; n <= count; n++) {
      const iso = toIso(new Date(first.getFullYear(), first.getMonth(), n));
      const guest = this.booked().get(iso);
      const state: DayState = iso < today ? 'past' : guest ? 'booked' : blocked.has(iso) ? 'blocked' : 'free';
      out.push({ iso, num: n, state, weekend: isWeekendNight(iso), guest });
    }
    return out;
  });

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
    return String(Math.round((day.weekend ? d.weekendPrice : d.pricePerNight) / 1000));
  }

  label(day: Day): string {
    const base = `${day.num} ${MONTHS[this.month().getMonth()]}`;
    switch (day.state) {
      case 'booked': return `${base}: bron qilingan (${day.guest})`;
      case 'blocked': return `${base}: yopiq, ochish uchun bosing`;
      case 'past': return `${base}: o‘tgan kun`;
      default: return `${base}: bo‘sh, yopish uchun bosing`;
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

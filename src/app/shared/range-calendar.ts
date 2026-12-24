import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, linkedSignal, model, output, signal } from '@angular/core';
import { DateRange } from '../core/models';
import { isFree, isWeekendNight } from '../core/pricing';
import { addDays, nightsBetween, parseIso, toIso, todayIso } from '../core/util/format';
import { Icon } from './icon';

export const MONTHS_UZ = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
const WEEKDAYS_UZ = ['Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh', 'Ya'];
/** How far ahead a stay can be booked. */
const MONTHS_AHEAD = 12;

export interface StayRange {
  checkIn: string;
  checkOut: string;
}

interface Day {
  iso: string;
  n: number;
  disabled: boolean;
  /** Why it can't be picked (tooltip / screen readers). */
  note: string;
  busy: boolean;
  weekend: boolean;
  today: boolean;
  price: string;
  deal: number;
}

/**
 * Range calendar: the first tap is the arrival, the second the departure.
 * Booked nights are crossed out, a stay can't run over them, and with
 * `priceOf` each day shows its nightly price.
 */
@Component({
  selector: 'app-range-calendar',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="rc__nav">
      <button type="button" class="rc__arrow" aria-label="Oldingi oy" [disabled]="offset() <= 0" (click)="offset.set(offset() - 1)">
        <app-icon name="chevron-left" [size]="18" />
      </button>
      <button type="button" class="rc__arrow" aria-label="Keyingi oy" [disabled]="offset() >= maxOffset" (click)="offset.set(offset() + 1)">
        <app-icon name="chevron-right" [size]="18" />
      </button>
    </div>
    <div class="rc__months" [style.--rc-cols]="months()" (keydown)="onKey($event)" (mouseleave)="hover.set('')">
      @for (m of grid(); track m.key) {
        <section class="rc__month" [attr.aria-label]="m.title">
          <h3 class="rc__title">{{ m.title }}</h3>
          <div class="rc__week" aria-hidden="true">
            @for (w of weekdays; track w; let i = $index) { <span [class.rc__we]="i === 4 || i === 5">{{ w }}</span> }
          </div>
          <div class="rc__grid" role="grid">
            @for (blank of m.lead; track $index) { <span></span> }
            @for (d of m.days; track d.iso) {
              <button type="button" class="rc__day" [attr.data-iso]="d.iso"
                [class.is-start]="d.iso === start()" [class.is-end]="d.iso === shownEnd()"
                [class.is-in]="inRange(d.iso)" [class.is-busy]="d.busy" [class.is-today]="d.today"
                [class.is-we]="d.weekend" [class.has-price]="!!d.price" [class.is-deal]="!!d.deal"
                [disabled]="d.disabled" [attr.title]="d.note || null"
                [attr.aria-pressed]="d.iso === start() || d.iso === end()"
                [attr.aria-label]="label(d)" [tabindex]="d.iso === focusIso() ? 0 : -1"
                (click)="pick(d.iso)" (mouseenter)="hover.set(d.iso)" (focus)="focusIso.set(d.iso)">
                <span class="rc__n">{{ d.n }}</span>
                @if (d.price) { <span class="rc__p">{{ d.price }}</span> }
                @if (d.deal) { <span class="rc__deal" aria-hidden="true">−{{ d.deal }}%</span> }
              </button>
            }
          </div>
        </section>
      }
    </div>
  `,
  styles: `
    :host { position: relative; display: block; --rc-cell: 44px; }
    .rc__nav { position: absolute; inset: 0 0 auto; display: flex; justify-content: space-between; pointer-events: none; }
    .rc__arrow { pointer-events: auto; display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%;
      border: 1px solid var(--border); background: var(--surface); color: var(--text); transition: background 0.15s; }
    .rc__arrow:hover:not(:disabled) { background: var(--soft); }
    .rc__arrow:disabled { opacity: 0.35; }
    .rc__months { display: grid; grid-template-columns: repeat(var(--rc-cols), minmax(0, calc(var(--rc-cell) * 7))); gap: 36px; justify-content: center; }
    .rc__title { margin: 0 0 14px; height: 36px; display: grid; place-items: center; font-size: 15.5px; font-weight: 600; }
    .rc__week, .rc__grid { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); }
    .rc__week span { height: 28px; display: grid; place-items: center; font-size: 12px; color: var(--muted); }
    .rc__week .rc__we { color: #c2410c; }
    .rc__grid { row-gap: 2px; }
    .rc__day { position: relative; aspect-ratio: 1; max-height: var(--rc-cell); padding: 0; border: 0; background: none; color: var(--text);
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0; font: inherit; font-size: 14.5px;
      cursor: pointer; isolation: isolate; }
    .rc__day::before { content: ''; position: absolute; inset: 2px; z-index: -1; border-radius: 50%; transition: box-shadow 0.12s; }
    .rc__day:hover:not(:disabled)::before { box-shadow: inset 0 0 0 1.5px var(--text); }
    .rc__day:focus-visible { outline: none; }
    .rc__day:focus-visible::before { box-shadow: 0 0 0 2px var(--focus); }
    .rc__day.is-today .rc__n { text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1.5px; }
    .rc__day.is-we:not(:disabled) .rc__n { font-weight: 500; }
    .rc__p { font-size: 10.5px; line-height: 1; color: var(--muted); margin-top: 2px; font-variant-numeric: tabular-nums; }
    .rc__day.is-we .rc__p { color: #c2410c; }
    .rc__day.is-deal .rc__p { color: var(--deal-text); font-weight: 700; }
    .rc__deal { position: absolute; top: -3px; right: -2px; z-index: 1; padding: 0 3px; border-radius: 5px; background: var(--deal); color: var(--deal-ink);
      font-size: 8.5px; font-weight: 700; line-height: 13px; pointer-events: none; }
    .rc__day:disabled { color: var(--muted); opacity: 0.45; cursor: default; }
    .rc__day.is-busy .rc__n { text-decoration: line-through; }
    .rc__day.is-in { background: var(--soft); }
    .rc__day.is-start { background: linear-gradient(90deg, transparent 50%, var(--soft) 50%); }
    .rc__day.is-end { background: linear-gradient(90deg, var(--soft) 50%, transparent 50%); }
    .rc__day.is-start.is-end { background: none; }
    .rc__day.is-start::before, .rc__day.is-end::before { background: var(--ink); }
    .rc__day.is-start, .rc__day.is-end { color: var(--on-ink); font-weight: 600; }
    .rc__day.is-start .rc__p, .rc__day.is-end .rc__p { color: inherit; opacity: 0.75; }
    @media (max-width: 719.98px) {
      :host { --rc-cell: calc((min(100vw, 480px) - 48px) / 7); }
      .rc__months { gap: 24px; }
    }
  `,
})
export class RangeCalendar {
  private el = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly checkIn = input('');
  readonly checkOut = input('');
  readonly months = input(2);
  /** Booked / blocked nights of one dacha. */
  readonly busy = input<DateRange[] | undefined>(undefined);
  /** Nightly price for a date; shown under the day number. */
  readonly priceOf = input<((iso: string) => number) | null>(null);
  /** Percent off for a date; marks the day. */
  readonly dealOf = input<((iso: string) => number) | null>(null);
  readonly minNights = input(1);
  /** Which end the next tap sets. */
  readonly picking = model<'in' | 'out'>('in');
  readonly rangeChange = output<StayRange>();

  protected readonly weekdays = WEEKDAYS_UZ;
  protected readonly maxOffset = MONTHS_AHEAD - 1;
  private readonly today = todayIso();
  private readonly thisMonth = this.today.slice(0, 7);

  protected start = linkedSignal(() => this.checkIn());
  protected end = linkedSignal(() => this.checkOut());
  protected hover = signal('');
  protected focusIso = linkedSignal(() => this.checkIn() || this.today);
  /** Months after the current one shown first; starts at the arrival month. */
  protected offset = linkedSignal(() => Math.max(0, Math.min(this.maxOffset, this.monthDiff(this.checkIn() || this.today))));

  /** While choosing the departure, hovering previews the stay. */
  protected shownEnd = computed(() => {
    const h = this.hover();
    if (this.picking() === 'out' && h && h > this.start() && this.canEnd(h)) return h;
    return this.picking() === 'out' ? '' : this.end();
  });

  protected grid = computed(() => {
    const first = parseIso(this.thisMonth + '-01');
    return Array.from({ length: this.months() }, (_, k) => {
      const m = new Date(first.getFullYear(), first.getMonth() + this.offset() + k, 1);
      const count = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
      const days: Day[] = Array.from({ length: count }, (_, i) => this.day(toIso(new Date(m.getFullYear(), m.getMonth(), i + 1)), i + 1));
      return {
        key: toIso(m),
        title: `${MONTHS_UZ[m.getMonth()]} ${m.getFullYear()}`,
        lead: Array.from({ length: (m.getDay() + 6) % 7 }),
        days,
      };
    });
  });

  protected inRange(iso: string) {
    const s = this.start();
    const e = this.shownEnd();
    return !!s && !!e && iso > s && iso < e;
  }

  protected pick(iso: string) {
    if (this.picking() === 'out' && iso > this.start() && this.canEnd(iso)) {
      this.end.set(iso);
      this.picking.set('in');
      this.rangeChange.emit({ checkIn: this.start(), checkOut: iso });
      return;
    }
    this.start.set(iso);
    this.end.set('');
    this.picking.set('out');
  }

  protected label(d: Day) {
    const date = parseIso(d.iso);
    let s = `${d.n} ${MONTHS_UZ[date.getMonth()]}`;
    if (d.iso === this.start()) s += ', kelish';
    if (d.iso === this.end()) s += ', ketish';
    if (d.price) s += `, ${d.price} mln so‘m`;
    if (d.deal) s += `, ${d.deal}% chegirma`;
    if (d.note) s += `, ${d.note}`;
    return s;
  }

  protected onKey(e: KeyboardEvent) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!step) return;
    e.preventDefault();
    const next = addDays(this.focusIso(), step);
    if (next < this.today) return;
    const diff = this.monthDiff(next);
    if (diff > this.maxOffset) return;
    if (diff < this.offset()) this.offset.set(diff);
    else if (diff >= this.offset() + this.months()) this.offset.set(diff - this.months() + 1);
    this.focusIso.set(next);
    setTimeout(() => this.el.nativeElement.querySelector<HTMLElement>(`[data-iso="${next}"]`)?.focus());
  }

  private day(iso: string, n: number): Day {
    const busy = this.busy();
    const nightBusy = !isFree(busy, iso, addDays(iso, 1));
    let disabled = iso < this.today;
    let note = '';
    if (!disabled) {
      if (this.picking() === 'out' && iso > this.start()) {
        if (!this.canEnd(iso)) {
          disabled = true;
          note = nightsBetween(this.start(), iso) < this.minNights() ? `kamida ${this.minNights()} kecha` : 'oraliqda band kunlar bor';
        }
      } else if (nightBusy) {
        disabled = true;
        note = 'band';
      }
    }
    const p = this.priceOf();
    const price = p && !disabled && !nightBusy ? short(p(iso)) : '';
    const deal = !disabled && !nightBusy ? (this.dealOf()?.(iso) ?? 0) : 0;
    return { iso, n, disabled, note, busy: nightBusy && iso >= this.today, weekend: isWeekendNight(iso), today: iso === this.today, price, deal };
  }

  private canEnd(iso: string) {
    return nightsBetween(this.start(), iso) >= this.minNights() && isFree(this.busy(), this.start(), iso);
  }

  private monthDiff(iso: string) {
    const [y, m] = iso.split('-').map(Number);
    const [ty, tm] = this.thisMonth.split('-').map(Number);
    return (y - ty) * 12 + (m - tm);
  }
}

/** 1 900 000 → "1,9"; prices are shown in millions of so‘m. */
function short(v: number) {
  return (Math.round(v / 100_000) / 10).toString().replace('.', ',');
}

import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { DateRange } from '../core/models';
import { formatDayDate, nightsBetween } from '../core/util/format';
import { Icon } from './icon';
import { RangeCalendar, StayRange } from './range-calendar';

/**
 * "Kelish | Ketish" field that opens the range calendar: as a popover on
 * desktop, a bottom panel on phones, or right below the field (`inline`,
 * for use inside sheets and side panels).
 */
@Component({
  selector: 'app-date-field',
  imports: [Icon, RangeCalendar],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.is-open]': 'open()',
    '(document:pointerdown)': 'onOutside($event)',
    '(keydown.escape)': 'close()',
  },
  template: `
    <div class="df__trigger" [class.is-open]="open()">
      <button type="button" class="df__half" [class.is-active]="open() && picking() === 'in'" aria-haspopup="dialog"
        [attr.aria-expanded]="open()" (click)="openAt('in')">
        <span class="df__label">Kelish</span>
        <span class="df__value"><app-icon name="calendar" [size]="15" /> {{ fmt(checkIn()) }}</span>
      </button>
      <button type="button" class="df__half" [class.is-active]="open() && picking() === 'out'" aria-haspopup="dialog"
        [attr.aria-expanded]="open()" (click)="openAt('out')">
        <span class="df__label">Ketish</span>
        <span class="df__value">{{ fmt(checkOut()) }}</span>
      </button>
    </div>
    @if (open()) {
      @if (!inline()) { <div class="df__backdrop" (click)="close()"></div> }
      <div class="df__pop" [class.df__pop--inline]="inline()" [class.df__pop--end]="align() === 'end'" role="dialog" aria-label="Sanalarni tanlash">
        <div class="df__head">
          <div>
            <p class="df__title">{{ picking() === 'out' ? 'Ketish sanasini tanlang' : 'Kelish sanasini tanlang' }}</p>
            <p class="df__sub">{{ summary() }}</p>
          </div>
          @if (!inline()) {
            <button type="button" class="df__x" aria-label="Yopish" (click)="close()"><app-icon name="x" [size]="18" /></button>
          }
        </div>
        <app-range-calendar [checkIn]="checkIn()" [checkOut]="checkOut()" [months]="monthsShown()" [busy]="busy()"
          [priceOf]="priceOf()" [dealOf]="dealOf()" [minNights]="minNights()" [(picking)]="picking" (rangeChange)="picked($event)" />
        <div class="df__foot">
          <span class="df__legend">
            @if (priceOf()) { Narxlar — mln so‘m/kecha · } <i class="df__dot"></i> Ju–Sh — dam olish kunlari
            @if (dealOf()) { · <i class="df__dot df__dot--deal"></i> chegirma }
          </span>
          <button type="button" class="btn btn--primary df__done" (click)="close()">Tayyor</button>
        </div>
      </div>
    }
  `,
  styles: `
    :host { position: relative; display: block; }
    .df__trigger { display: flex; height: 58px; border: 1px solid var(--border); border-radius: 18px; background: var(--surface); }
    .df__trigger.is-open { border-color: var(--text); }
    .df__half { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; gap: 2px; padding: 0 16px;
      border: 0; background: none; text-align: left; font: inherit; color: var(--text); border-radius: 17px; }
    .df__half + .df__half { border-left: 1px solid var(--border); border-radius: 0 17px 17px 0; }
    .df__half:first-child { border-radius: 17px 0 0 17px; }
    .df__half:hover { background: var(--soft); }
    .df__half.is-active { background: var(--soft); box-shadow: inset 0 0 0 2px var(--text); }
    .df__half:focus-visible { outline: 2px solid var(--focus); outline-offset: -2px; }
    .df__label { font-size: 12px; color: var(--muted); }
    .df__value { display: flex; align-items: center; gap: 6px; font-size: 14.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .df__half:last-child .df__value { padding-left: 0; }
    .df__backdrop { display: none; }
    .df__pop { position: absolute; top: calc(100% + 10px); left: 0; z-index: 60; width: max-content; padding: 22px 24px 18px;
      background: var(--surface); border: 1px solid var(--border); border-radius: 24px;
      box-shadow: 0 18px 48px rgb(20 20 20 / 0.16); animation: df-in 0.16s ease-out; }
    .df__pop--end { left: auto; right: 0; }
    .df__pop--inline { position: static; width: auto; margin-top: 10px; padding: 16px 8px 12px; box-shadow: none; animation: none; }
    @keyframes df-in { from { opacity: 0; transform: translateY(-6px); } }
    .df__head { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 14px; }
    .df__pop--inline .df__head { padding: 0 8px; }
    .df__title { margin: 0; font-size: 17px; font-weight: 600; }
    .df__sub { margin: 2px 0 0; font-size: 13.5px; color: var(--muted); }
    .df__x { display: grid; place-items: center; width: 36px; height: 36px; border-radius: 50%; border: 0; background: var(--soft); color: var(--text); }
    .df__foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 14px; padding-top: 14px; border-top: 1px solid var(--border); }
    .df__pop--inline .df__foot { padding: 12px 8px 0; }
    .df__legend { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--muted); }
    .df__dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #c2410c; }
    .df__dot--deal { background: var(--deal); border-radius: 2px; }
    .df__done { height: 42px; padding: 0 22px; }
    @media (max-width: 719.98px) {
      .df__pop:not(.df__pop--inline) { position: fixed; inset: auto 0 0; z-index: 6001; width: auto; max-height: 88dvh; overflow-y: auto;
        padding: 20px 16px calc(16px + env(safe-area-inset-bottom)); border-radius: 24px 24px 0 0; animation: df-up 0.22s ease-out; }
      .df__backdrop { display: block; position: fixed; inset: 0; z-index: 6000; background: rgb(0 0 0 / 0.4); }
      .df__legend { font-size: 11.5px; }
      @keyframes df-up { from { transform: translateY(40px); opacity: 0; } }
    }
  `,
})
export class DateField {
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly checkIn = input.required<string>();
  readonly checkOut = input.required<string>();
  readonly busy = input<DateRange[] | undefined>(undefined);
  readonly priceOf = input<((iso: string) => number) | null>(null);
  readonly dealOf = input<((iso: string) => number) | null>(null);
  readonly minNights = input(1);
  readonly months = input(2);
  readonly inline = input(false);
  /** Popover edge: 'end' opens it leftwards from the right side. */
  readonly align = input<'start' | 'end'>('start');
  readonly rangeChange = output<StayRange>();

  protected open = signal(false);
  protected picking = signal<'in' | 'out'>('in');
  protected monthsShown = computed(() => (this.inline() || !this.wide() ? 1 : this.months()));
  private wide = signal(true);
  protected summary = computed(() => {
    const n = nightsBetween(this.checkIn(), this.checkOut());
    return n > 0 ? `${this.fmt(this.checkIn())} — ${this.fmt(this.checkOut())} · ${n} kecha` : 'Sanalarni tanlang';
  });

  protected fmt(iso: string) {
    return iso ? formatDayDate(iso) : '—';
  }

  openAt(p: 'in' | 'out') {
    this.wide.set(matchMedia('(min-width: 720px)').matches);
    this.picking.set(p);
    this.open.set(true);
    setTimeout(() => this.host.nativeElement.querySelector('.df__pop')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }

  close() {
    this.open.set(false);
    this.picking.set('in');
  }

  protected picked(r: StayRange) {
    this.rangeChange.emit(r);
  }

  onOutside(e: Event) {
    if (this.open() && !this.inline() && !this.host.nativeElement.contains(e.target as Node)) this.close();
  }
}

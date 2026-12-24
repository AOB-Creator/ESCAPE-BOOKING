import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { Icon } from './icon';
import { Stepper } from './stepper';

export interface Guests {
  adults: number;
  children: number;
}

/** Most dachas take up to 30 people; the search allows that much. */
const SEARCH_MAX = 30;
const GROUPS = [2, 4, 6, 8, 10, 15, 20];

/** "6 mehmon · 4 katta, 2 bola" */
export function guestsLabel(g: Guests, long = true): string {
  const total = g.adults + g.children;
  if (!g.children) return `${total} mehmon`;
  return long ? `${total} mehmon · ${g.adults} katta, ${g.children} bola` : `${total} mehmon, ${g.children} bola`;
}

/**
 * Who is coming: adults and children with steppers, quick group sizes,
 * and — on a dacha page — the dacha's capacity.
 */
@Component({
  selector: 'app-guest-picker',
  imports: [Icon, Stepper],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="gp__row">
      <span class="gp__ico" aria-hidden="true"><app-icon name="user" [size]="18" /></span>
      <span class="gp__text"><span class="gp__title">Kattalar</span><span class="gp__meta">13 yosh va undan katta</span></span>
      <app-stepper label="Kattalar" [min]="1" [max]="limit() - children()" [value]="adults()" (valueChange)="set($event, children())" />
    </div>
    <div class="gp__row">
      <span class="gp__ico" aria-hidden="true"><app-icon name="smile" [size]="18" /></span>
      <span class="gp__text"><span class="gp__title">Bolalar</span><span class="gp__meta">2–12 yosh</span></span>
      <app-stepper label="Bolalar" [min]="0" [max]="limit() - adults()" [value]="children()" (valueChange)="set(adults(), $event)" />
    </div>

    <div class="gp__groups">
      <p class="gp__label">Guruh hajmi</p>
      <div class="gp__chips" role="group" aria-label="Guruh hajmi">
        @for (n of groups(); track n) {
          <button type="button" class="gp__chip" [class.is-on]="total() === n" [attr.aria-pressed]="total() === n" (click)="pickGroup(n)">{{ n }}</button>
        }
      </div>
    </div>

    @if (max(); as m) {
      <div class="gp__cap" [class.is-over]="total() > m">
        <div class="gp__cap-line">
          <span>Bu dacha <strong>{{ m }} kishigacha</strong></span>
          <span>{{ total() }} / {{ m }}</span>
        </div>
        <span class="gp__bar" aria-hidden="true"><i [style.width.%]="fill()"></i></span>
        @if (total() > m) { <span class="gp__warn">Mehmonlar soni dacha sig‘imidan ko‘p — kamaytiring</span> }
      </div>
    }
    <p class="gp__note"><app-icon name="info" [size]="14" /> 2 yoshgacha chaqaloqlar hisobga olinmaydi</p>
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 4px; text-align: left; }
    .gp__row { display: flex; align-items: center; gap: 12px; padding: 10px 0; }
    .gp__row + .gp__row { border-top: 1px solid var(--border); }
    .gp__ico { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 50%; background: var(--soft); flex: none; }
    .gp__text { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .gp__title { font-weight: 500; font-size: 15px; }
    .gp__meta { font-size: 12.5px; color: var(--muted); }
    .gp__row app-stepper { width: 132px; flex: none; }
    .gp__groups { margin-top: 6px; padding-top: 12px; border-top: 1px solid var(--border); }
    .gp__label { margin: 0 0 8px; font-size: 12.5px; color: var(--muted); }
    .gp__chips { display: flex; flex-wrap: wrap; gap: 6px; }
    .gp__chip { min-width: 42px; height: 34px; padding: 0 10px; border-radius: 99px; border: 1px solid var(--border); background: var(--surface);
      color: var(--text); font: inherit; font-size: 13.5px; transition: border-color 0.12s, background 0.12s; }
    .gp__chip:hover { border-color: var(--text); }
    .gp__chip.is-on { background: var(--ink); border-color: var(--ink); color: var(--on-ink); }
    .gp__cap { margin-top: 10px; padding: 10px 12px; border-radius: 14px; background: var(--soft); display: flex; flex-direction: column; gap: 6px; font-size: 13px; }
    .gp__cap-line { display: flex; justify-content: space-between; gap: 8px; }
    .gp__cap strong { font-weight: 600; }
    .gp__bar { display: block; height: 6px; border-radius: 99px; background: var(--border); overflow: hidden; }
    .gp__bar i { display: block; height: 100%; border-radius: inherit; background: var(--ink); transition: width 0.2s; }
    .gp__cap.is-over { background: #fff1f0; color: #c3261c; }
    .gp__cap.is-over .gp__bar i { background: #e5372b; }
    .gp__warn { font-size: 12.5px; }
    .gp__note { display: flex; align-items: center; gap: 6px; margin: 8px 0 0; font-size: 12px; color: var(--muted); }
  `,
})
export class GuestPicker {
  readonly adults = input.required<number>();
  readonly children = input.required<number>();
  /** The dacha's capacity, when picking for one dacha. */
  readonly max = input<number | null>(null);
  readonly guestsChange = output<Guests>();

  protected total = computed(() => this.adults() + this.children());
  /** Steppers stop at the capacity, but never below what is already chosen. */
  protected limit = computed(() => Math.max(this.max() ?? SEARCH_MAX, this.total()));
  protected fill = computed(() => Math.min(100, (this.total() / (this.max() || 1)) * 100));
  protected groups = computed(() => {
    const m = this.max();
    const list = m ? GROUPS.filter((n) => n < m) : GROUPS;
    return m && !list.includes(m) ? [...list, m] : list;
  });

  protected set(adults: number, children: number) {
    this.guestsChange.emit({ adults: Math.max(1, adults), children: Math.max(0, children) });
  }

  protected pickGroup(n: number) {
    const children = Math.min(this.children(), n - 1);
    this.set(n - children, children);
  }
}

/**
 * "Mehmonlar" field that opens the guest picker: a popover on desktop,
 * a bottom panel on phones, or right below the field (`inline`).
 */
@Component({
  selector: 'app-guest-field',
  imports: [Icon, GuestPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:pointerdown)': 'onOutside($event)',
    '(keydown.escape)': 'open.set(false)',
  },
  template: `
    <button type="button" class="gf__trigger" [class.is-open]="open()" [class.is-over]="over()" aria-haspopup="dialog"
      [attr.aria-expanded]="open()" (click)="toggle()">
      <app-icon name="users" [size]="17" />
      <span class="gf__text">
        <span class="gf__label">Mehmonlar</span>
        <span class="gf__value">{{ label() }}</span>
      </span>
      <app-icon name="chevron-down" [size]="16" class="gf__chev" />
    </button>
    @if (open()) {
      @if (!inline()) { <div class="gf__backdrop" (click)="open.set(false)"></div> }
      <div class="gf__pop" [class.gf__pop--inline]="inline()" [class.gf__pop--end]="align() === 'end'" role="dialog" aria-label="Mehmonlar soni">
        @if (!inline()) {
          <div class="gf__head">
            <p class="gf__title">Kim boradi?</p>
            <button type="button" class="gf__x" aria-label="Yopish" (click)="open.set(false)"><app-icon name="x" [size]="18" /></button>
          </div>
        }
        <app-guest-picker [adults]="adults()" [children]="children()" [max]="max()" (guestsChange)="guestsChange.emit($event)" />
        <div class="gf__foot">
          <button type="button" class="link-btn" (click)="guestsChange.emit({ adults: 2, children: 0 })">Tozalash</button>
          <button type="button" class="btn btn--primary gf__done" (click)="open.set(false)">Tayyor</button>
        </div>
      </div>
    }
  `,
  styles: `
    :host { position: relative; display: block; }
    .gf__trigger { display: flex; align-items: center; gap: 10px; width: 100%; height: 58px; padding: 0 16px; border: 1px solid var(--border);
      border-radius: 18px; background: var(--surface); color: var(--text); font: inherit; text-align: left; }
    .gf__trigger:hover { background: var(--soft); }
    .gf__trigger.is-open { border-color: var(--text); box-shadow: inset 0 0 0 1px var(--text); }
    .gf__trigger.is-over { border-color: #e5372b; }
    .gf__trigger:focus-visible { outline: 2px solid var(--focus); outline-offset: 2px; }
    .gf__text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .gf__label { font-size: 12px; color: var(--muted); }
    .gf__value { font-size: 14.5px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .gf__chev { color: var(--muted); transition: transform 0.2s; }
    .gf__trigger.is-open .gf__chev { transform: rotate(180deg); }
    .gf__backdrop { display: none; }
    .gf__pop { position: absolute; top: calc(100% + 10px); left: 0; text-align: left; z-index: 60; width: 380px; padding: 18px 20px 16px;
      background: var(--surface); border: 1px solid var(--border); border-radius: 24px; box-shadow: 0 18px 48px rgb(20 20 20 / 0.16);
      animation: gf-in 0.16s ease-out; }
    .gf__pop--end { left: auto; right: 0; }
    .gf__pop--inline { position: static; width: auto; margin-top: 10px; padding: 8px 14px 12px; box-shadow: none; animation: none; }
    @keyframes gf-in { from { opacity: 0; transform: translateY(-6px); } }
    .gf__head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 4px; }
    .gf__title { margin: 0; font-size: 17px; font-weight: 600; }
    .gf__x { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; border: 0; background: var(--soft); color: var(--text); }
    .gf__foot { display: flex; align-items: center; justify-content: space-between; margin-top: 12px; padding-top: 12px; border-top: 1px solid var(--border); }
    .gf__done { height: 42px; padding: 0 22px; }
    @media (max-width: 719.98px) {
      .gf__pop:not(.gf__pop--inline) { position: fixed; inset: auto 0 0; z-index: 6001; width: auto; max-height: 88dvh; overflow-y: auto;
        padding: 20px 18px calc(16px + env(safe-area-inset-bottom)); border-radius: 24px 24px 0 0; }
      .gf__backdrop { display: block; position: fixed; inset: 0; z-index: 6000; background: rgb(0 0 0 / 0.4); }
    }
  `,
})
export class GuestField {
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly adults = input.required<number>();
  readonly children = input.required<number>();
  readonly max = input<number | null>(null);
  readonly inline = input(false);
  readonly align = input<'start' | 'end'>('start');
  readonly guestsChange = output<Guests>();

  protected open = signal(false);
  protected over = computed(() => !!this.max() && this.adults() + this.children() > this.max()!);
  protected label = computed(() => guestsLabel({ adults: this.adults(), children: this.children() }));

  toggle() {
    this.open.set(!this.open());
    if (this.open()) setTimeout(() => this.host.nativeElement.querySelector('.gf__pop')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }));
  }

  onOutside(e: Event) {
    if (this.open() && !this.inline() && !this.host.nativeElement.contains(e.target as Node)) this.open.set(false);
  }
}

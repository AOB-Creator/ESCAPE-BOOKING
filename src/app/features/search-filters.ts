import { GuestTypePicker } from '../shared/guest-type-picker';
import { ChangeDetectionStrategy, Component, computed, inject, input, model, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AMENITY_LABELS, DACHA_TYPES, FILTER_AMENITIES } from '../core/data/mock-data';
import { AmenityId, SearchCriteria } from '../core/models';
import { DateField } from '../shared/date-field';
import { PlacePicker } from '../shared/place-picker';
import { GuestField } from '../shared/guest-picker';
import { DachaStore, PRICE_MAX, PRICE_MIN, PRICE_STEP } from '../core/state/dacha.store';
import { addDays, formatSum, todayIso } from '../core/util/format';
import { AMENITY_ICONS, Icon } from '../shared/icon';

const BINS = 26;

/** Search form fields; used inside the mobile sheet and the desktop sidebar. */
@Component({
  selector: 'app-search-filters',
  imports: [FormsModule, Icon, DateField, GuestField, PlacePicker, GuestTypePicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'stack' },
  template: `
    @if (!compact()) {
      <div>
        <h3 class="h2">Dacha qidirish</h3>
        <p class="muted sub">Sana, mehmonlar soni va kerakli qulayliklarni tanlang</p>
      </div>
    }

    <div class="field">
      <label class="field__label" [for]="prefix() + 'query'">Joylashuv</label>
      <span class="input input--icon-end" [class.is-focus]="placeOpen()">
        <input [id]="prefix() + 'query'" [name]="prefix() + 'query'" placeholder="Hudud, qishloq yoki dacha" [ngModel]="c().query"
          role="combobox" aria-autocomplete="list" [attr.aria-expanded]="placeOpen()" [attr.aria-controls]="prefix() + 'places'"
          [attr.aria-activedescendant]="places()?.activeDomId() ?? null"
          (ngModelChange)="patch({ query: $event }); placeOpen.set(true)" (focus)="placeOpen.set(true)" (blur)="placeOpen.set(false)"
          (keydown)="placeOpen() && places()?.key($event)" (keydown.escape)="placeOpen.set(false)" autocomplete="off" />
        @if (c().query) {
          <button type="button" class="sf__clear" aria-label="Joylashuvni tozalash" (mousedown)="$event.preventDefault()" (click)="patch({ query: '' })">
            <app-icon name="x" [size]="16" />
          </button>
        } @else {
          <app-icon name="search" [size]="18" />
        }
      </span>
      @if (placeOpen()) {
        <app-place-picker class="sf__places" role="listbox" [id]="prefix() + 'places'" [listId]="prefix() + 'pl'" [query]="c().query" [current]="c().query"
          (picked)="patch({ query: $event }); placeOpen.set(false)" (left)="placeOpen.set(false)" />
      }
    </div>

    <div class="field">
      <span class="field__label">Sanalar</span>
      <app-date-field [inline]="true" [checkIn]="c().checkIn" [checkOut]="c().checkOut" (rangeChange)="patch($event)" />
    </div>

    <div class="field">
      <span class="field__label">Mehmonlar</span>
      <app-guest-field [inline]="true" [adults]="c().adults" [children]="c().children" (guestsChange)="patch($event)" />
    </div>

    <fieldset class="field">
      <legend class="field__label">Narx oralig‘i (ish kuni, 1 kecha)</legend>
      <div class="histogram" aria-hidden="true">
        @for (b of bars(); track $index) {
          <span class="histogram__bar" [class.is-in]="b.inRange" [style.height.%]="b.h"></span>
        }
      </div>
      <div class="range">
        <div class="range__track" aria-hidden="true">
          <span class="range__fill" [style.left.%]="pct(c().minPrice)" [style.right.%]="100 - pct(c().maxPrice)"></span>
        </div>
        <input type="range" [name]="prefix() + 'minR'" aria-label="Minimal narx" [min]="PRICE_MIN" [max]="PRICE_MAX" [step]="PRICE_STEP"
          [ngModel]="c().minPrice" (ngModelChange)="setMin(+$event)" [attr.aria-valuetext]="fmt(c().minPrice)" />
        <input type="range" [name]="prefix() + 'maxR'" aria-label="Maksimal narx" [min]="PRICE_MIN" [max]="PRICE_MAX" [step]="PRICE_STEP"
          [ngModel]="c().maxPrice" (ngModelChange)="setMax(+$event)" [attr.aria-valuetext]="fmt(c().maxPrice)" />
      </div>
      <div class="grid-2 prices">
        <label class="field">
          <span class="field__label field__label--sm">Min narx</span>
          <input class="input" [name]="prefix() + 'min'" inputmode="numeric" [value]="fmt(c().minPrice)"
            (change)="setMin(parse($any($event.target).value)); $any($event.target).value = fmt(c().minPrice)" />
        </label>
        <label class="field">
          <span class="field__label field__label--sm">Max narx</span>
          <input class="input" [name]="prefix() + 'max'" inputmode="numeric" [value]="fmt(c().maxPrice)"
            (change)="setMax(parse($any($event.target).value)); $any($event.target).value = fmt(c().maxPrice)" />
        </label>
      </div>
    </fieldset>

    <button type="button" class="deals-toggle" [class.is-on]="c().dealsOnly" [attr.aria-pressed]="!!c().dealsOnly"
      (click)="patch({ dealsOnly: !c().dealsOnly })">
      <span class="deals-toggle__icon"><app-icon name="percent" [size]="16" /></span>
      <span class="deals-toggle__text"><strong>Faqat chegirmalilar</strong><span class="meta">Uy egasi narxni tushirgan kunlar bor</span></span>
      <span class="deals-toggle__sw" aria-hidden="true"></span>
    </button>

    <fieldset class="field">
      <legend class="field__label">Kimlar keladi</legend>
      <app-guest-type-picker [optional]="true" [value]="c().guestType" (pick)="patch({ guestType: $event })" />
    </fieldset>

    <fieldset class="field">
      <legend class="field__label">Yotoqxonalar soni</legend>
      <div class="chip-wrap" role="radiogroup" aria-label="Yotoqxonalar soni">
        @for (n of bedroomOptions; track n) {
          <button type="button" role="radio" class="chip chip--sm" [class.is-active]="c().minBedrooms === n"
            [attr.aria-checked]="c().minBedrooms === n" (click)="patch({ minBedrooms: n })">{{ n ? n + '+' : 'Farqi yo‘q' }}</button>
        }
      </div>
    </fieldset>

    <fieldset class="field">
      <legend class="field__label">Joy turi</legend>
      <div class="chip-wrap" role="radiogroup" aria-label="Joy turi">
        @for (t of types; track t.id) {
          <button type="button" role="radio" class="chip" [class.is-active]="c().type === t.id"
            [attr.aria-checked]="c().type === t.id" (click)="patch({ type: t.id })">{{ t.label }}</button>
        }
      </div>
    </fieldset>

    <fieldset class="field">
      <legend class="field__label">Qulayliklar</legend>
      <div class="chip-wrap">
        @for (a of amenities; track a) {
          @let on = c().amenities.includes(a);
          <button type="button" class="chip" [class.is-active]="on" [attr.aria-pressed]="on" (click)="toggleAmenity(a)">
            <app-icon [name]="amenityIcons[a]" [size]="16" /> {{ amenityLabels[a] }}
            <span class="chip__count" [attr.aria-label]="amenityCounts()[a] + ' ta dacha'">{{ amenityCounts()[a] }}</span>
          </button>
        }
      </div>
    </fieldset>
  `,
  styles: `
    .sub { margin: 4px 0 0; }
    .chip--sm { height: 38px; padding: 0 14px; }
    .sf__clear { display: grid; place-items: center; width: 30px; height: 30px; border: 0; border-radius: 50%; background: var(--soft); color: var(--text); flex: none; }
    .sf__places { margin-top: 8px; padding: 6px; border: 1px solid var(--border); border-radius: 18px; background: var(--surface); max-height: 420px; overflow-y: auto; }
    .deals-toggle { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 14px; margin-bottom: 18px; border: 1px solid var(--border);
      border-radius: 18px; background: var(--surface); color: var(--text); font: inherit; text-align: left; }
    .deals-toggle.is-on { border-color: #e0b400; background: var(--deal-soft); }
    .deals-toggle__icon { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 50%; background: var(--deal); color: var(--deal-ink); flex: none; }
    .deals-toggle__text { flex: 1; display: flex; flex-direction: column; min-width: 0; }
    .deals-toggle__text strong { font-weight: 500; font-size: 14.5px; }
    .deals-toggle__sw { width: 40px; height: 24px; border-radius: 99px; background: var(--border); position: relative; flex: none; transition: background 0.15s; }
    .deals-toggle__sw::after { content: ''; position: absolute; top: 3px; left: 3px; width: 18px; height: 18px; border-radius: 50%; background: #fff; transition: transform 0.15s; box-shadow: 0 1px 3px rgb(0 0 0 / 0.2); }
    .deals-toggle.is-on .deals-toggle__sw { background: #141414; }
    .deals-toggle.is-on .deals-toggle__sw::after { transform: translateX(16px); }
    .chip__count { min-width: 20px; padding: 1px 6px; border-radius: 99px; background: var(--soft); color: var(--muted); font-size: 12px; text-align: center; }
    .chip.is-active .chip__count { background: rgb(255 255 255 / 0.2); color: inherit; }
    .prices { margin-top: 14px; }
    .histogram { display: flex; align-items: flex-end; gap: 3px; height: 72px; padding: 0 10px; }
    .histogram__bar { flex: 1; background: var(--border); border-radius: 3px 3px 0 0; min-height: 4px; }
    .histogram__bar.is-in { background: var(--text); }
    .range { position: relative; height: 22px; margin-top: -1px; }
    .range__track { position: absolute; left: 10px; right: 10px; top: 0; height: 2px; background: var(--border); }
    .range__fill { position: absolute; top: 0; bottom: 0; background: var(--text); }
    .range input { position: absolute; inset: -10px 0 auto; width: 100%; height: 22px; margin: 0;
      background: none; appearance: none; -webkit-appearance: none; pointer-events: none; }
    .range input::-webkit-slider-runnable-track { background: none; height: 22px; }
    .range input::-moz-range-track { background: none; }
    .range input::-webkit-slider-thumb { -webkit-appearance: none; pointer-events: auto; width: 20px; height: 20px;
      margin-top: 1px; border-radius: 50%; background: var(--surface); border: 2px solid var(--text); cursor: grab; }
    .range input::-moz-range-thumb { pointer-events: auto; width: 16px; height: 16px; border-radius: 50%;
      background: var(--surface); border: 2px solid var(--text); cursor: grab; }
    .range input:focus-visible { outline: none; }
    .range input:focus-visible::-webkit-slider-thumb { box-shadow: 0 0 0 3px var(--bg), 0 0 0 5px var(--focus); }
    .range input:focus-visible::-moz-range-thumb { box-shadow: 0 0 0 3px var(--bg), 0 0 0 5px var(--focus); }
  `,
})
export class SearchFilters {
  private store = inject(DachaStore);
  readonly c = model.required<SearchCriteria>({ alias: 'criteria' });
  protected placeOpen = signal(false);
  protected places = viewChild(PlacePicker);
  /** Hides the intro heading (sidebar use). */
  readonly compact = input(false);
  /** Keeps control names unique when two forms are on the page. */
  readonly prefix = input('s-');

  protected readonly PRICE_MIN = PRICE_MIN;
  protected readonly PRICE_MAX = PRICE_MAX;
  protected readonly PRICE_STEP = PRICE_STEP;
  protected readonly types = DACHA_TYPES;
  protected readonly amenities = FILTER_AMENITIES;
  protected readonly amenityLabels = AMENITY_LABELS;
  protected readonly amenityIcons = AMENITY_ICONS;
  protected readonly today = todayIso();
  protected readonly bedroomOptions = [0, 1, 2, 3, 4, 5];
  /** How many dachas have each amenity — shown on the chips. */
  protected amenityCounts = computed(() => {
    const counts = {} as Record<AmenityId, number>;
    for (const a of FILTER_AMENITIES) counts[a] = 0;
    for (const d of this.store.dachas()) for (const a of d.amenities) if (a in counts) counts[a]++;
    return counts;
  });

  /** Price distribution of all dachas, smoothed — bars inside the range are dark. */
  protected bars = computed(() => {
    const prices = this.store.allPrices();
    const width = (PRICE_MAX - PRICE_MIN) / BINS;
    const sigma = width * 1.6;
    const raw = Array.from({ length: BINS }, (_, i) => {
      const x = PRICE_MIN + width * (i + 0.5);
      return prices.reduce((sum, p) => sum + Math.exp(-(((x - p) / sigma) ** 2)), 0);
    });
    const max = Math.max(...raw, 1);
    const { minPrice, maxPrice } = this.c();
    return raw.map((v, i) => {
      const x = PRICE_MIN + width * (i + 0.5);
      return { h: 6 + (v / max) * 94, inRange: x >= minPrice && x <= maxPrice };
    });
  });

  patch(p: Partial<SearchCriteria>) {
    this.c.update((c) => ({ ...c, ...p }));
  }

  toggleAmenity(a: AmenityId) {
    const list = this.c().amenities;
    this.patch({ amenities: list.includes(a) ? list.filter((x) => x !== a) : [...list, a] });
  }


  setMin(v: number) {
    this.patch({ minPrice: this.clamp(Math.min(v, this.c().maxPrice - PRICE_STEP)) });
  }

  setMax(v: number) {
    this.patch({ maxPrice: this.clamp(Math.max(v, this.c().minPrice + PRICE_STEP)) });
  }

  pct(v: number) {
    return ((v - PRICE_MIN) / (PRICE_MAX - PRICE_MIN)) * 100;
  }

  fmt(v: number) {
    return formatSum(v);
  }

  parse(v: string) {
    return Number(v.replace(/\D/g, '')) || 0;
  }

  private clamp(v: number) {
    return Math.min(PRICE_MAX, Math.max(PRICE_MIN, Math.round(v / PRICE_STEP) * PRICE_STEP));
  }
}

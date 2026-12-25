import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { GUEST_TYPES, GuestType } from '../core/guest-types';
import { Icon, IconName } from './icon';

/**
 * "Kimlar keladi?": one guest type. In search it can be left as "Farqi yo‘q";
 * on a dacha, types the host does not take are shown but disabled.
 */
@Component({
  selector: 'app-guest-type-picker',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="gtp" role="radiogroup" [attr.aria-label]="label()">
      @if (optional()) {
        <button type="button" role="radio" class="gtp__chip" [class.is-on]="!value()" [attr.aria-checked]="!value()" (click)="pick.emit(undefined)">Farqi yo‘q</button>
      }
      @for (t of types; track t.id) {
        <button type="button" role="radio" class="gtp__chip" [class.is-on]="value() === t.id" [attr.aria-checked]="value() === t.id"
          [disabled]="!takes(t.id)" [attr.title]="takes(t.id) ? t.hint : 'Bu dacha qabul qilmaydi'" (click)="pick.emit(t.id)">
          <app-icon [name]="icon(t.icon)" [size]="15" /> {{ t.label }}
        </button>
      }
    </div>
  `,
  styles: `
    .gtp { display: flex; flex-wrap: wrap; gap: 6px; }
    .gtp__chip { display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 12px; border-radius: 99px; border: 1px solid var(--border);
      background: var(--surface); color: var(--text); font: inherit; font-size: 13.5px; cursor: pointer; transition: border-color 0.12s, background 0.12s; }
    .gtp__chip:hover:not(:disabled) { border-color: var(--text); }
    .gtp__chip.is-on { background: var(--ink); border-color: var(--ink); color: var(--on-ink); }
    .gtp__chip:disabled { opacity: 0.4; cursor: not-allowed; text-decoration: line-through; }
  `,
})
export class GuestTypePicker {
  readonly value = input<GuestType | undefined>();
  /** The dacha's guest types; empty = takes everyone. */
  readonly allowed = input<GuestType[] | undefined>();
  readonly optional = input(false);
  readonly label = input('Kimlar keladi');
  readonly pick = output<GuestType | undefined>();
  protected readonly types = GUEST_TYPES;

  takes(t: GuestType) {
    const a = this.allowed();
    return !a?.length || a.includes(t);
  }

  icon(name: string) {
    return name as IconName;
  }
}

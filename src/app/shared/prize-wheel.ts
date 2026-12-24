import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Booking, BookingPrize } from '../core/models';
import { WHEEL, prizeById, prizeOdds } from '../core/prize-wheel';
import { BookingStore } from '../core/state/booking.store';
import { Icon } from './icon';

const SEG = 360 / WHEEL.length;
const COLORS = ['#e5372b', '#fff4e6', '#141414', '#ffd34d', '#e5372b', '#fff4e6', '#141414', '#ffd34d'];
const INK = ['#fff', '#141414', '#fff', '#141414', '#fff', '#141414', '#fff', '#141414'];

/** Point on the wheel (centre 150,150), angle clockwise from the top. */
function at(r: number, deg: number) {
  const a = ((deg - 90) * Math.PI) / 180;
  return `${(150 + r * Math.cos(a)).toFixed(2)} ${(150 + r * Math.sin(a)).toFixed(2)}`;
}

/**
 * The prize wheel. The result is drawn by the server before the wheel
 * moves; the animation only lands on it.
 */
@Component({
  selector: 'app-prize-wheel',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="pw" [class.is-done]="result()">
      <div class="pw__stage">
        <svg class="pw__pointer" viewBox="0 0 40 46" aria-hidden="true"><path d="M20 44 L4 10 A17 17 0 1 1 36 10 Z" fill="#141414" /><circle cx="20" cy="17" r="6" fill="#fff" /></svg>
        <svg class="pw__wheel" viewBox="0 0 300 300" role="img" [attr.aria-label]="'Sovg‘alar: ' + labels"
          [style.transform]="'rotate(' + angle() + 'deg)'" [style.transition-duration.ms]="duration()" (transitionend)="landed()">
          <circle cx="150" cy="150" r="148" fill="#141414" />
          @for (s of segments; track $index) {
            <path [attr.d]="s.path" [attr.fill]="s.fill" stroke="#141414" stroke-width="1.5" />
            <g [attr.transform]="'rotate(' + s.mid + ' 150 150)'">
              <text x="150" y="44" text-anchor="middle" font-size="24">{{ s.emoji }}</text>
              <text x="150" y="68" text-anchor="middle" font-size="11.5" font-weight="700" [attr.fill]="s.ink">{{ s.line1 }}</text>
              @if (s.line2) { <text x="150" y="82" text-anchor="middle" font-size="11.5" font-weight="700" [attr.fill]="s.ink">{{ s.line2 }}</text> }
            </g>
          }
          @for (d of dots; track $index) { <circle [attr.cx]="d.x" [attr.cy]="d.y" r="3.2" fill="#ffd34d" /> }
          <circle cx="150" cy="150" r="30" fill="#141414" stroke="#ffd34d" stroke-width="3" />
          <text x="150" y="157" text-anchor="middle" font-size="20">🎁</text>
        </svg>
        @if (result()?.kind && result()!.kind !== 'none') {
          <div class="pw__confetti" aria-hidden="true">@for (c of confetti; track $index) {<i [style.left.%]="c.x" [style.background]="c.c" [style.animation-delay.ms]="c.d"></i>}</div>
        }
      </div>

      @if (result(); as r) {
        <div class="pw__result" role="status" aria-live="polite">
          <span class="pw__emoji">{{ r.emoji }}</span>
          @switch (r.kind) {
            @case ('item') {
              <p class="pw__title">Tabriklaymiz! Siz yutdingiz:</p>
              <p class="pw__prize">{{ r.title }}</p>
              <p class="pw__how">Uy egasi sovg‘ani dachaga kelganingizda beradi. U “Bronlarim”da shu bron yonida ko‘rinib turadi.</p>
            }
            @case ('points') {
              <p class="pw__title">Tabriklaymiz! Siz yutdingiz:</p>
              <p class="pw__prize">{{ r.title }}</p>
              <p class="pw__how">Bonus dam olib bo‘lgach hamyoningizga tushadi — keyingi bronda ishlatasiz.</p>
            }
            @default {
              <p class="pw__prize">Bu safar omad kelmadi</p>
              <p class="pw__how">Har bir yangi bron — yana bitta aylantirish. Keyingi safar albatta!</p>
            }
          }
          <button type="button" class="btn btn--primary btn--block" (click)="closed.emit()">Yaxshi</button>
        </div>
      } @else {
        <div class="pw__cta">
          <p class="pw__lead">Har bir to‘langan bronga bitta bepul aylantirish</p>
          <button type="button" class="btn btn--primary btn--block pw__go" [disabled]="busy()" (click)="go()">
            {{ busy() ? 'Aylanmoqda…' : 'Aylantirish' }}
          </button>
          @if (error()) { <p class="error">{{ error() }}</p> }
        </div>
      }
      <a class="pw__rules" routerLink="/legal/wheel" (click)="closed.emit()"><app-icon name="info" [size]="14" /> Aksiya qoidalari va yutish ehtimollari</a>
    </div>
  `,
  styles: `
    :host { display: block; }
    .pw { display: flex; flex-direction: column; align-items: center; gap: 16px; text-align: center; }
    .pw__stage { position: relative; width: min(320px, 82vw); aspect-ratio: 1; margin-top: 18px; }
    .pw__wheel { width: 100%; height: 100%; display: block; border-radius: 50%; box-shadow: 0 16px 40px rgb(0 0 0 / 0.25);
      transition-property: transform; transition-timing-function: cubic-bezier(0.12, 0.7, 0.1, 1); will-change: transform; }
    .pw__wheel text { font-family: inherit; user-select: none; }
    .pw__pointer { position: absolute; top: -20px; left: 50%; z-index: 2; width: 38px; transform: translateX(-50%); filter: drop-shadow(0 3px 4px rgb(0 0 0 / 0.3)); }
    .pw__cta, .pw__result { width: 100%; display: flex; flex-direction: column; align-items: center; gap: 8px; }
    .pw__lead { margin: 0; color: var(--muted); font-size: 14px; }
    .pw__go { height: 54px; font-size: 17px; }
    .pw__result { animation: pw-in 0.35s ease-out; }
    @keyframes pw-in { from { opacity: 0; transform: translateY(8px) scale(0.98); } }
    .pw__emoji { font-size: 44px; line-height: 1; }
    .pw__title { margin: 0; color: var(--muted); font-size: 14px; }
    .pw__prize { margin: 0; font-size: 20px; font-weight: 700; }
    .pw__how { margin: 0 0 6px; color: var(--muted); font-size: 14px; max-width: 360px; }
    .pw__rules { display: inline-flex; align-items: center; gap: 6px; color: var(--muted); font-size: 13px; text-decoration: underline; }
    .pw__confetti { position: absolute; inset: 0; pointer-events: none; overflow: visible; }
    .pw__confetti i { position: absolute; top: 40%; width: 8px; height: 12px; border-radius: 2px; opacity: 0; animation: pw-fall 1.6s ease-out forwards; }
    @keyframes pw-fall { 0% { opacity: 1; transform: translateY(0) rotate(0); } 100% { opacity: 0; transform: translateY(-160px) translateX(var(--dx, 0)) rotate(540deg); } }
    @media (prefers-reduced-motion: reduce) { .pw__confetti { display: none; } }
  `,
})
export class PrizeWheel {
  private store = inject(BookingStore);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly booking = input.required<Booking>();
  readonly closed = output<void>();

  protected readonly segments = WHEEL.map((id, i) => {
    const p = prizeById(id);
    // Two lines: the last word goes below ("50 000" / "bonus").
    const words = p.short.split(' ');
    const line1 = words.length > 1 ? words.slice(0, -1).join(' ') : p.short;
    const rest = words.length > 1 ? [words.at(-1)!] : [];
    const from = i * SEG;
    const to = from + SEG;
    return {
      path: `M150 150 L${at(146, from)} A146 146 0 0 1 ${at(146, to)} Z`,
      mid: from + SEG / 2,
      fill: COLORS[i],
      ink: INK[i],
      emoji: p.emoji,
      line1,
      line2: rest.join(' '),
    };
  });
  protected readonly dots = WHEEL.map((_, i) => {
    const [x, y] = at(146, i * SEG).split(' ');
    return { x, y };
  });
  protected readonly labels = [...new Set(WHEEL.map((id) => prizeById(id).short))].join(', ');
  protected readonly odds = prizeOdds();
  protected readonly confetti = Array.from({ length: 28 }, (_, i) => ({
    x: 10 + ((i * 37) % 80),
    c: ['#e5372b', '#ffd34d', '#16a34a', '#2563eb', '#141414'][i % 5],
    d: (i % 7) * 60,
  }));

  protected angle = signal(0);
  protected duration = signal(0);
  protected busy = signal(false);
  protected error = signal('');
  private pending: BookingPrize | null = null;
  protected shown = signal<BookingPrize | null>(null);
  /** An earlier result (already spun) is shown straight away. */
  protected result = computed(() => this.shown() ?? (this.busy() ? null : (this.booking().prize ?? null)));

  async go() {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const res = await this.store.spin(this.booking());
      this.pending = res.prize;
      const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const jitter = (Math.random() - 0.5) * (SEG * 0.6);
      const target = 360 - (res.segment * SEG + SEG / 2) + jitter;
      const base = this.angle() - (this.angle() % 360);
      this.duration.set(reduce ? 400 : 5200);
      this.angle.set(base + (reduce ? 360 : 360 * 7) + target);
      // In case transitionend never fires (tab hidden, etc).
      setTimeout(() => this.landed(), (reduce ? 400 : 5200) + 300);
    } catch (err) {
      this.error.set((err as Error).message || 'Xatolik. Qayta urinib ko‘ring');
      this.busy.set(false);
    }
  }

  protected landed() {
    if (!this.pending) return;
    this.shown.set(this.pending);
    this.pending = null;
    this.busy.set(false);
    // The result card sits under the wheel: bring it into view.
    setTimeout(() => this.host.nativeElement.querySelector('.pw__result')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
  }
}

import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Booking, BookingPrize } from '../core/models';
import { WHEEL, prizeById, prizeOdds } from '../core/prize-wheel';
import { BookingStore } from '../core/state/booking.store';
import { Icon } from './icon';

const SEG = 360 / WHEEL.length;
/** Segment look by position: brand yellow, black and white; "no prize" stays plain white. */
const FILL = ['url(#pw-y)', 'url(#pw-k)', 'url(#pw-y)', 'url(#pw-w)', 'url(#pw-y)', 'url(#pw-k)', 'url(#pw-y)', 'url(#pw-w)'];
const INK = ['#141414', '#ffd21f', '#141414', '#141414', '#141414', '#ffd21f', '#141414', '#141414'];
const BULBS = 24;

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
    <div class="pw" [class.is-done]="result()" [class.is-spinning]="busy()">
      <div class="pw__stage">
        <div class="pw__halo" aria-hidden="true"></div>
        <svg class="pw__pointer" viewBox="0 0 44 54" aria-hidden="true">
          <defs><linearGradient id="pw-pt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe27a" /><stop offset="1" stop-color="#f2b600" /></linearGradient></defs>
          <path d="M22 52 L5 16 A18 18 0 1 1 39 16 Z" fill="url(#pw-pt)" stroke="#141414" stroke-width="3" stroke-linejoin="round" />
          <circle cx="22" cy="19" r="6.5" fill="#141414" />
        </svg>
        <svg class="pw__ring" viewBox="0 0 300 300" aria-hidden="true">
          <defs>
            <linearGradient id="pw-rim" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b2b2b" /><stop offset="1" stop-color="#0a0a0a" /></linearGradient>
          </defs>
          <circle cx="150" cy="150" r="149" fill="url(#pw-rim)" />
          @for (b of bulbs; track $index) {
            <circle class="pw__bulb" [class.is-alt]="$index % 2" [attr.cx]="b.x" [attr.cy]="b.y" r="3.6" />
          }
        </svg>
        <svg class="pw__wheel" viewBox="0 0 300 300" role="img" [attr.aria-label]="'Sovg‘alar: ' + labels"
          [style.transform]="'rotate(' + angle() + 'deg)'" [style.transition-duration.ms]="duration()" (transitionend)="landed()">
          <defs>
            <radialGradient id="pw-y" cx="150" cy="150" r="132" gradientUnits="userSpaceOnUse"><stop offset="0.25" stop-color="#ffe680" /><stop offset="1" stop-color="#ffc800" /></radialGradient>
            <radialGradient id="pw-k" cx="150" cy="150" r="132" gradientUnits="userSpaceOnUse"><stop offset="0.25" stop-color="#3a3a3a" /><stop offset="1" stop-color="#111" /></radialGradient>
            <radialGradient id="pw-w" cx="150" cy="150" r="132" gradientUnits="userSpaceOnUse"><stop offset="0.25" stop-color="#fff" /><stop offset="1" stop-color="#f1ede4" /></radialGradient>
            <radialGradient id="pw-hub" cx="0.35" cy="0.3" r="0.8"><stop offset="0" stop-color="#ffe680" /><stop offset="1" stop-color="#e0a800" /></radialGradient>
          </defs>
          @for (s of segments; track $index) {
            <path [attr.d]="s.path" [attr.fill]="s.fill" />
            <g [attr.transform]="'rotate(' + s.mid + ' 150 150)'">
              <circle cx="150" cy="41" r="16" [attr.fill]="s.badge" />
              <text x="150" y="47.5" text-anchor="middle" font-size="18">{{ s.emoji }}</text>
              <g [attr.transform]="'rotate(' + (s.mid > 180 ? 90 : -90) + ' 150 91)'" [attr.fill]="s.ink" font-weight="800" text-anchor="middle" font-size="11">
                <text x="150" [attr.y]="s.line2 ? 88 : 95">{{ s.line1 }}</text>
                @if (s.line2) { <text x="150" y="101" font-weight="600" font-size="10" opacity="0.85">{{ s.line2 }}</text> }
              </g>
            </g>
          }
          @for (s of segments; track $index) {
            <line x1="150" y1="150" [attr.x2]="s.edge.x" [attr.y2]="s.edge.y" stroke="#141414" stroke-width="2.5" />
          }
          <circle cx="150" cy="150" r="132" fill="none" stroke="#141414" stroke-width="3" />
          <circle cx="150" cy="150" r="27" fill="#141414" />
          <circle cx="150" cy="150" r="22" fill="url(#pw-hub)" />
          <text x="150" y="157" text-anchor="middle" font-size="19">🎁</text>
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
    .pw__stage { position: relative; width: min(330px, 84vw); aspect-ratio: 1; margin-top: 22px; }
    .pw__halo { position: absolute; inset: -14px; border-radius: 50%; background: radial-gradient(closest-side, rgb(255 210 31 / 0.35), transparent); filter: blur(6px); }
    .pw__ring { position: absolute; inset: 0; width: 100%; height: 100%; filter: drop-shadow(0 18px 30px rgb(0 0 0 / 0.28)); }
    .pw__bulb { fill: #ffd21f; animation: pw-blink 1.2s steps(1) infinite; }
    .pw__bulb.is-alt { animation-delay: 0.6s; }
    .pw.is-spinning .pw__bulb { animation-duration: 0.3s; }
    .pw.is-spinning .pw__bulb.is-alt { animation-delay: 0.15s; }
    @keyframes pw-blink { 0% { fill: #ffd21f; filter: drop-shadow(0 0 3px #ffd21f); } 50% { fill: #6b5a1a; filter: none; } }
    .pw__wheel { position: absolute; inset: 0; width: 100%; height: 100%; display: block;
      transition-property: transform; transition-timing-function: cubic-bezier(0.12, 0.7, 0.1, 1); will-change: transform; }
    .pw__wheel text { font-family: inherit; user-select: none; }
    .pw__pointer { position: absolute; top: -18px; left: 50%; z-index: 2; width: 40px; transform: translateX(-50%); filter: drop-shadow(0 4px 5px rgb(0 0 0 / 0.35)); }
    .pw.is-spinning .pw__pointer { animation: pw-tick 0.12s ease-in-out infinite alternate; }
    @keyframes pw-tick { to { transform: translateX(-50%) rotate(-7deg); } }
    @media (prefers-reduced-motion: reduce) { .pw__bulb, .pw.is-spinning .pw__pointer { animation: none; } }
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
      path: `M150 150 L${at(132, from)} A132 132 0 0 1 ${at(132, to)} Z`,
      mid: from + SEG / 2,
      fill: FILL[i],
      ink: INK[i],
      badge: INK[i] === '#ffd21f' ? 'rgb(255 255 255 / 0.12)' : 'rgb(255 255 255 / 0.7)',
      edge: (([x, y]) => ({ x, y }))(at(132, from).split(' ')),
      emoji: p.emoji,
      line1,
      line2: rest.join(' '),
    };
  });
  protected readonly bulbs = Array.from({ length: BULBS }, (_, i) => {
    const [x, y] = at(141, (i * 360) / BULBS).split(' ');
    return { x, y };
  });
  protected readonly labels = [...new Set(WHEEL.map((id) => prizeById(id).short))].join(', ');
  protected readonly odds = prizeOdds();
  protected readonly confetti = Array.from({ length: 28 }, (_, i) => ({
    x: 10 + ((i * 37) % 80),
    c: ['#ffd21f', '#ff9f1c', '#22c55e', '#3b82f6', '#f2b600'][i % 5],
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

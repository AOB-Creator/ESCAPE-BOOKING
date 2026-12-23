import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  inject,
  input,
  model,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Icon } from './icon';
import { PhotoPipe, sizedPhoto } from './pipes';

export type GalleryView = 'closed' | 'grid' | 'viewer';

/**
 * Full photo gallery of a dacha: a "all photos" page (grid) and a full-screen
 * viewer with arrows, keyboard (← → Esc Home End), swipe and a thumbnail strip.
 * The viewer returns to the grid when it was opened from there.
 */
@Component({
  selector: 'app-photo-gallery',
  imports: [Icon, PhotoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:keydown)': 'onKey($event)' },
  template: `
    @if (view() === 'grid') {
      <div class="pg" role="dialog" aria-modal="true" [attr.aria-label]="title() + ': barcha rasmlar'">
        <header class="pg__bar">
          <button #first type="button" class="pg__icon" aria-label="Yopish" (click)="close()">
            <app-icon name="chevron-left" [size]="22" />
          </button>
          <div class="pg__heading">
            <p class="pg__title">{{ title() }}</p>
            <p class="pg__sub">{{ photos().length }} ta rasm</p>
          </div>
          <span class="pg__spacer"></span>
        </header>
        <div class="pg__body">
          <ul class="pg__grid">
            @for (p of photos(); track $index; let i = $index) {
              <li class="pg__cell" [class.pg__cell--wide]="i % 3 === 0">
                <button type="button" class="pg__tile" [attr.aria-label]="(i + 1) + '-rasmni kattalashtirish'" (click)="openAt(i, true)">
                  <img [src]="p | photo: i % 3 === 0 ? 1400 : 900" [alt]="alt(i)" loading="lazy" decoding="async" />
                </button>
              </li>
            }
          </ul>
        </div>
      </div>
    }

    @if (view() === 'viewer') {
      <div class="lb" role="dialog" aria-modal="true" [attr.aria-label]="title() + ': rasm ' + (index() + 1) + ' / ' + photos().length">
        <header class="lb__bar">
          <button #first type="button" class="lb__btn" (click)="closeViewer()">
            <app-icon name="x" [size]="18" /> {{ fromGrid ? 'Orqaga' : 'Yopish' }}
          </button>
          <p class="lb__count" aria-live="polite">{{ index() + 1 }} / {{ photos().length }}</p>
          <button type="button" class="lb__btn lb__btn--ghost" (click)="toGrid()">
            <app-icon name="grid" [size]="16" /> <span class="lb__hide-sm">Barcha rasmlar</span>
          </button>
        </header>

        <div class="lb__stage" (pointerdown)="down($event)" (pointerup)="up($event)" (pointercancel)="dragX = null">
          <button type="button" class="lb__nav lb__nav--prev" aria-label="Oldingi rasm" [disabled]="index() === 0" (click)="go(-1)">
            <app-icon name="chevron-left" [size]="24" />
          </button>
          @for (i of [index()]; track i) {
            <figure class="lb__figure">
              <img class="lb__img" [src]="photos()[i] | photo: 2000" [alt]="alt(i)"
                [style.background-image]="'url(' + (photos()[i] | photo: 400) + ')'" draggable="false" />
            </figure>
          }
          <button type="button" class="lb__nav lb__nav--next" aria-label="Keyingi rasm" [disabled]="index() === photos().length - 1" (click)="go(1)">
            <app-icon name="chevron-right" [size]="24" />
          </button>
        </div>

        <ul #strip class="lb__strip" aria-label="Rasmlar">
          @for (p of photos(); track $index; let i = $index) {
            <li>
              <button type="button" class="lb__thumb" [class.is-active]="i === index()" [attr.aria-current]="i === index() ? 'true' : null"
                [attr.aria-label]="(i + 1) + '-rasm'" (click)="index.set(i)">
                <img [src]="p | photo: 200" alt="" loading="lazy" />
              </button>
            </li>
          }
        </ul>
      </div>
    }
  `,
  styles: `
    :host { display: contents; }
    .pg, .lb { position: fixed; inset: 0; z-index: 5000; animation: pg-in 0.22s ease-out; }
    @keyframes pg-in { from { opacity: 0; transform: translateY(12px); } }
    .pg { background: var(--bg); overflow-y: auto; overscroll-behavior: contain; }
    .pg__bar { position: sticky; top: 0; z-index: 2; display: flex; align-items: center; gap: 12px; padding: 12px max(16px, env(safe-area-inset-left));
      padding-top: calc(12px + env(safe-area-inset-top)); background: color-mix(in srgb, var(--bg) 88%, transparent);
      backdrop-filter: blur(14px); border-bottom: 1px solid var(--border); }
    .pg__icon { display: grid; place-items: center; width: 42px; height: 42px; border-radius: 50%; border: 0; background: var(--surface); color: var(--text); }
    .pg__heading { min-width: 0; flex: 1; text-align: center; }
    .pg__title { margin: 0; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .pg__sub { margin: 0; font-size: 13px; color: var(--muted); }
    .pg__spacer { width: 42px; }
    .pg__body { max-width: 980px; margin: 0 auto; padding: 16px 12px 48px; }
    .pg__grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .pg__cell--wide { grid-column: 1 / -1; }
    .pg__tile { display: block; width: 100%; padding: 0; border: 0; border-radius: 14px; overflow: hidden; background: var(--soft); aspect-ratio: 4 / 3; cursor: zoom-in; }
    .pg__cell--wide .pg__tile { aspect-ratio: 16 / 10; }
    .pg__tile img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform 0.5s ease, filter 0.2s; }
    .pg__tile:hover img { transform: scale(1.03); filter: brightness(0.94); }
    .pg__tile:focus-visible { outline: 3px solid var(--ink); outline-offset: 2px; }

    .lb { background: #0c0c0c; color: #fff; display: grid; grid-template-rows: auto minmax(0, 1fr) auto; }
    .lb__bar { display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: calc(10px + env(safe-area-inset-top)) 16px 10px; }
    .lb__btn { display: inline-flex; align-items: center; gap: 8px; height: 40px; padding: 0 16px; border-radius: 99px; border: 0;
      background: rgb(255 255 255 / 0.12); color: #fff; font: inherit; font-size: 14px; }
    .lb__btn:hover { background: rgb(255 255 255 / 0.2); }
    .lb__btn--ghost { background: transparent; border: 1px solid rgb(255 255 255 / 0.25); }
    .lb__count { margin: 0; font-size: 14px; font-variant-numeric: tabular-nums; opacity: 0.85; }
    .lb__stage { position: relative; min-height: 0; overflow: hidden; touch-action: pan-y; user-select: none; }
    .lb__figure { position: absolute; inset: 8px 12px; margin: 0; display: grid; place-items: center; animation: lb-fade 0.25s ease; }
    @keyframes lb-fade { from { opacity: 0; transform: scale(0.985); } }
    .lb__img { max-width: 100%; max-height: 100%; object-fit: contain; border-radius: 6px; background-size: cover; background-position: center; }
    .lb__nav { position: absolute; top: 50%; transform: translateY(-50%); z-index: 1; display: grid; place-items: center;
      width: 52px; height: 52px; border-radius: 50%; border: 0; background: rgb(255 255 255 / 0.92); color: #141414;
      box-shadow: 0 6px 20px rgb(0 0 0 / 0.35); transition: transform 0.15s, opacity 0.15s; }
    .lb__nav:hover:not(:disabled) { transform: translateY(-50%) scale(1.06); }
    .lb__nav:disabled { opacity: 0; pointer-events: none; }
    .lb__nav--prev { left: 20px; }
    .lb__nav--next { right: 20px; }
    .lb__strip { list-style: none; margin: 0; display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none;
      padding: 10px 16px calc(14px + env(safe-area-inset-bottom)); justify-content: safe center; }
    .lb__strip::-webkit-scrollbar { display: none; }
    .lb__thumb { display: block; width: 72px; height: 52px; padding: 0; border: 0; border-radius: 10px; overflow: hidden; opacity: 0.45;
      outline: 2px solid transparent; outline-offset: 2px; transition: opacity 0.15s, outline-color 0.15s; flex-shrink: 0; background: #222; }
    .lb__thumb img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .lb__thumb:hover { opacity: 0.8; }
    .lb__thumb.is-active { opacity: 1; outline-color: #fff; }
    @media (max-width: 719.98px) {
      .lb__nav { display: none; }
      .lb__hide-sm { display: none; }
      .lb__thumb { width: 56px; height: 42px; }
      .lb__figure { inset: 0; }
      .lb__img { border-radius: 0; }
    }
    @media (min-width: 720px) {
      .pg__body { padding: 24px 24px 64px; }
      .pg__grid { gap: 12px; }
      .pg__bar { padding-left: 24px; padding-right: 24px; }
      .lb__figure { inset: 12px 96px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .pg, .lb, .lb__figure { animation: none; }
    }
  `,
})
export class PhotoGallery {
  readonly photos = input.required<string[]>();
  readonly title = input('');
  readonly view = model<GalleryView>('closed');
  readonly index = model(0);

  private doc = inject(DOCUMENT);
  private first = viewChild<ElementRef<HTMLElement>>('first');
  private strip = viewChild<ElementRef<HTMLElement>>('strip');
  /** The viewer was opened from the grid: closing it goes back there. */
  protected fromGrid = false;
  protected dragX: number | null = null;
  private returnFocus: HTMLElement | null = null;
  private gridScroll = signal(0);

  constructor() {
    // Lock the page behind, move focus in, give it back on close.
    effect(() => {
      const open = this.view() !== 'closed';
      untracked(() => {
        this.doc.body.style.overflow = open ? 'hidden' : '';
        if (open) {
          if (!this.returnFocus) this.returnFocus = this.doc.activeElement as HTMLElement | null;
          queueMicrotask(() => this.first()?.nativeElement.focus());
        } else {
          this.returnFocus?.focus?.();
          this.returnFocus = null;
          this.fromGrid = false;
        }
      });
    });
    // Keep the active thumbnail in view and warm up the neighbours.
    effect(() => {
      const i = this.index();
      if (this.view() !== 'viewer') return;
      untracked(() => {
        queueMicrotask(() => {
          const el = this.strip()?.nativeElement.children[i] as HTMLElement | undefined;
          el?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
        });
        for (const j of [i - 1, i + 1]) {
          const url = this.photos()[j];
          if (url) new Image().src = sizedPhoto(url, 2000);
        }
      });
    });
  }

  openAt(i: number, fromGrid = false) {
    if (fromGrid) {
      this.fromGrid = true;
      this.gridScroll.set(this.doc.querySelector('.pg')?.scrollTop ?? 0);
    }
    this.index.set(i);
    this.view.set('viewer');
  }

  go(step: number) {
    const next = Math.min(this.photos().length - 1, Math.max(0, this.index() + step));
    this.index.set(next);
  }

  toGrid() {
    this.fromGrid = false;
    this.view.set('grid');
  }

  closeViewer() {
    if (this.fromGrid) {
      this.fromGrid = false;
      this.view.set('grid');
      const top = this.gridScroll();
      setTimeout(() => this.doc.querySelector('.pg')?.scrollTo({ top }));
    } else this.close();
  }

  close() {
    this.view.set('closed');
  }

  protected alt(i: number) {
    return `${this.title()} — ${i + 1}-rasm`;
  }

  onKey(e: KeyboardEvent) {
    if (this.view() === 'closed') return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (this.view() === 'viewer') this.closeViewer();
      else this.close();
      return;
    }
    if (this.view() !== 'viewer') return;
    if (e.key === 'ArrowLeft') this.go(-1);
    else if (e.key === 'ArrowRight') this.go(1);
    else if (e.key === 'Home') this.index.set(0);
    else if (e.key === 'End') this.index.set(this.photos().length - 1);
    else return;
    e.preventDefault();
  }

  down(e: PointerEvent) {
    this.dragX = e.clientX;
  }

  up(e: PointerEvent) {
    if (this.dragX === null) return;
    const dx = e.clientX - this.dragX;
    this.dragX = null;
    if (Math.abs(dx) > 50) this.go(dx < 0 ? 1 : -1);
  }
}

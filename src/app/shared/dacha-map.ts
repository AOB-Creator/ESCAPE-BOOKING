import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  model,
  signal,
  viewChild,
} from '@angular/core';
import { TASHKENT } from '../core/geo';
import { Dacha, LatLng } from '../core/models';
import { EngineOptions, MapEngine } from './map/engine';

/**
 * Map, loaded only when shown: Yandex Maps, or Leaflet + CARTO when Yandex cannot load.
 * - `pins`: price pins for `dachas`; clicking one sets `selected`.
 * - `area`: a soft circle around `point` (guests see the area, not the gate).
 * - `pick`: the host taps or drags to set `point`.
 */
@Component({
  selector: 'app-dacha-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'dmap', '[attr.data-engine]': 'engineName()' },
  template: `<div #el class="dmap__canvas" role="application" [attr.aria-label]="label()"></div>
    @if (failed()) {
      <p class="dmap__error meta">Xaritani yuklab bo‘lmadi. Internetni tekshiring.</p>
    }`,
})
export class DachaMap {
  readonly mode = input<'pins' | 'area' | 'pick'>('pins');
  readonly dachas = input<Dacha[]>([]);
  /** Price shown on each pin (so‘m), by dacha id. */
  readonly prices = input<Record<string, number>>({});
  /** Dachas drawn greyed out (booked on the chosen dates). */
  readonly muted = input<string[]>([]);
  readonly selected = model<string | null>(null);
  readonly point = model<LatLng | null>(null);
  /** Static preview: no dragging or zooming (e.g. the card on Home). */
  readonly still = input(false);
  readonly label = input('Xarita');

  private el = viewChild.required<ElementRef<HTMLElement>>('el');
  protected failed = signal(false);
  protected engineName = signal<'yandex' | 'leaflet' | null>(null);
  private engine?: MapEngine;
  private ready = signal(false);
  private fittedKey = '';
  private moved = false;
  private destroyed = false;

  constructor() {
    const destroyRef = inject(DestroyRef);
    destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.engine?.destroy();
    });

    afterNextRender(async () => {
      const el = this.el().nativeElement;
      const opts: EngineOptions = {
        mode: this.mode(),
        still: this.still(),
        center: TASHKENT,
        zoom: 9,
        onSelect: (id) => this.selected.set(id),
        onPoint: (p) => this.point.set(p),
        onUserMove: () => (this.moved = true),
        onZoom: () => this.mode() === 'pins' && this.redrawPins(false),
      };
      let engine: MapEngine | undefined;
      try {
        const { createYandexEngine } = await import('./map/yandex-engine');
        engine = await createYandexEngine(el, opts);
        this.engineName.set('yandex');
      } catch {
        try {
          el.replaceChildren();
          const { createLeafletEngine } = await import('./map/leaflet-engine');
          engine = await createLeafletEngine(el, opts);
          this.engineName.set('leaflet');
        } catch {
          this.failed.set(true);
          return;
        }
      }
      if (this.destroyed) {
        engine.destroy();
        return;
      }
      this.engine = engine;
      // The container can change size (split view, sheets). Until the user moves the map,
      // keep all pins in view as it resizes.
      const ro = new ResizeObserver(() => {
        engine.resize();
        if (!this.moved && this.mode() === 'pins') {
          this.fittedKey = '';
          this.redrawPins(true);
        }
      });
      ro.observe(el);
      destroyRef.onDestroy(() => ro.disconnect());
      this.ready.set(true);
    });

    effect(() => {
      if (!this.ready()) return;
      const mode = this.mode();
      if (mode === 'pins') {
        this.dachas();
        this.prices();
        this.muted();
        this.selected();
        this.redrawPins(true);
      } else this.engine!.drawPoint(mode, this.point());
    });
  }

  private redrawPins(maybeFit: boolean) {
    if (!this.engine) return;
    const dachas = this.dachas();
    const key = dachas.map((d) => d.id).join(',');
    const fit = maybeFit && key !== this.fittedKey;
    if (fit) this.fittedKey = key;
    this.engine.drawPins({ dachas, prices: this.prices(), muted: this.muted(), selected: this.selected(), fit, pan: maybeFit });
  }

  /** Centre the picker on a place (e.g. the chosen region) without setting a point. */
  centerOn(p: LatLng, zoom = 12) {
    this.engine?.centerOn(p, zoom);
  }
}

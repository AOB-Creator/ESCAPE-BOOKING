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
  untracked,
  viewChild,
} from '@angular/core';
import type * as Leaflet from 'leaflet';
import { MAP_TILES } from '../core/config';
import { TASHKENT, dachaPoint, shortSum } from '../core/geo';
import { Dacha, LatLng } from '../core/models';

/**
 * Leaflet map, loaded only when shown.
 * - `pins`: price pins for `dachas`; clicking one sets `selected`.
 * - `area`: a soft circle around `point` (guests see the area, not the gate).
 * - `pick`: the host taps or drags to set `point`.
 */
@Component({
  selector: 'app-dacha-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'dmap' },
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
  private L?: typeof Leaflet;
  private map?: Leaflet.Map;
  private layer?: Leaflet.LayerGroup;
  private fittedKey = '';
  private moved = false;

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(async () => {
      try {
        // Leaflet is CommonJS: production builds put its API on `default`, the dev server does not.
        const mod = (await import('leaflet')) as typeof Leaflet & { default?: typeof Leaflet };
        this.L = mod.default ?? mod;
      } catch {
        this.failed.set(true);
        return;
      }
      if (this.map) return;
      const L = this.L;
      const still = this.still();
      const map = L.map(this.el().nativeElement, {
        center: [TASHKENT.lat, TASHKENT.lng],
        zoom: 9,
        zoomControl: !still,
        dragging: !still,
        scrollWheelZoom: !still && this.mode() === 'pins',
        doubleClickZoom: !still,
        touchZoom: !still,
        boxZoom: false,
        keyboard: !still,
        attributionControl: true,
      });
      L.tileLayer(MAP_TILES.url, { attribution: MAP_TILES.attribution, maxZoom: MAP_TILES.maxZoom, subdomains: MAP_TILES.subdomains }).addTo(map);
      map.attributionControl.setPrefix(false);
      this.layer = L.layerGroup().addTo(map);
      map.on('click', (e: Leaflet.LeafletMouseEvent) => {
        if (this.mode() === 'pick') this.point.set({ lat: round(e.latlng.lat), lng: round(e.latlng.lng) });
        else if (this.mode() === 'pins') this.selected.set(null);
      });
      // Pins are grouped by screen distance, so regroup after zooming.
      map.on('zoomend', () => {
        if (this.mode() === 'pins') this.drawPins(this.dachas(), this.prices(), this.muted(), this.selected(), false);
      });
      this.map = map;
      // The container can change size (split view, sheets): keep tiles filling it.
      // Until the user moves the map, keep all pins in view as it resizes.
      map.on('dragstart', () => (this.moved = true));
      const ro = new ResizeObserver(() => {
        map.invalidateSize();
        if (!this.moved && this.mode() === 'pins') {
          this.fittedKey = '';
          this.drawPins(this.dachas(), this.prices(), this.muted(), this.selected());
        }
      });
      ro.observe(this.el().nativeElement);
      destroyRef.onDestroy(() => {
        ro.disconnect();
        map.remove();
      });
      this.ready.set(true);
    });

    effect(() => {
      if (!this.ready()) return;
      const mode = this.mode();
      if (mode === 'pins') this.drawPins(this.dachas(), this.prices(), this.muted(), this.selected());
      else this.drawPoint(mode, this.point());
    });
  }

  private ready = signal(false);

  private drawPins(list: Dacha[], prices: Record<string, number>, muted: string[], selected: string | null, fit = true) {
    const L = this.L!;
    const map = this.map!;
    this.layer!.clearLayers();
    const points: Leaflet.LatLngTuple[] = list.map((d) => {
      const p = dachaPoint(d);
      return [p.lat, p.lng];
    });
    // Re-fit only when the set of dachas changes, not on every selection.
    const key = list.map((d) => d.id).join(',');
    if (fit && key !== this.fittedKey) {
      this.fittedKey = key;
      if (points.length === 1) map.setView(points[0], 12, { animate: false });
      else if (points.length) map.fitBounds(L.latLngBounds(points), { padding: [48, 48], maxZoom: 12, animate: false });
    }

    // Group pins that would overlap on screen (the selected one stays on its own).
    const groups: { at: Leaflet.Point; items: number[] }[] = [];
    list.forEach((d, i) => {
      const at = map.latLngToLayerPoint(points[i]);
      const near = d.id === selected ? undefined : groups.find((g) => !g.items.some((j) => list[j].id === selected) && Math.abs(g.at.x - at.x) < 104 && Math.abs(g.at.y - at.y) < 36);
      if (near) near.items.push(i);
      else groups.push({ at, items: [i] });
    });
    for (const g of groups) {
      if (g.items.length < 2) continue;
      const members = g.items.map((i) => points[i]);
      const center = L.latLngBounds(members).getCenter();
      const from = Math.min(...g.items.map((i) => prices[list[i].id] ?? list[i].pricePerNight));
      const cluster = L.marker(center, {
        icon: L.divIcon({ className: 'map-pin-wrap', html: `<span class="map-pin map-pin--group"><b>${g.items.length}</b> ${shortSum(from)}+</span>`, iconSize: [0, 0] }),
        keyboard: true,
        title: `${g.items.length} ta dacha. Yaqinlashtirish`,
        riseOnHover: true,
      });
      cluster.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        this.moved = true;
        map.fitBounds(L.latLngBounds(members), { padding: [80, 80], maxZoom: 15 });
      });
      cluster.addTo(this.layer!);
    }

    for (const g of groups) {
      if (g.items.length > 1) continue;
      const d = list[g.items[0]];
      const price = prices[d.id] ?? d.pricePerNight;
      const cls = ['map-pin', d.id === selected ? 'is-selected' : '', muted.includes(d.id) ? 'is-muted' : ''].join(' ');
      const marker = L.marker(points[g.items[0]], {
        icon: L.divIcon({ className: 'map-pin-wrap', html: `<span class="${cls}">${shortSum(price)} <small>so‘m</small></span>`, iconSize: [0, 0] }),
        keyboard: true,
        title: d.name,
        riseOnHover: true,
        zIndexOffset: d.id === selected ? 1000 : 0,
      });
      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        this.selected.set(d.id);
      });
      marker.addTo(this.layer!);
    }
    if (fit && selected) {
      const d = list.find((x) => x.id === selected);
      if (d) {
        const p = dachaPoint(d);
        if (!this.map!.getBounds().pad(-0.1).contains([p.lat, p.lng])) this.map!.panTo([p.lat, p.lng]);
      }
    }
  }

  private drawPoint(mode: 'area' | 'pick', point: LatLng | null) {
    const L = this.L!;
    this.layer!.clearLayers();
    if (!point) return;
    const at: Leaflet.LatLngTuple = [point.lat, point.lng];
    if (mode === 'area') {
      L.circle(at, { radius: 700, color: '#e0a800', weight: 2, fillColor: '#ffd21f', fillOpacity: 0.25 }).addTo(this.layer!);
      L.marker(at, { icon: L.divIcon({ className: 'map-pin-wrap', html: '<span class="map-dot"></span>', iconSize: [0, 0] }), interactive: false }).addTo(this.layer!);
      untracked(() => this.map!.setView(at, 14));
      return;
    }
    const marker = L.marker(at, {
      draggable: true,
      icon: L.divIcon({ className: 'map-pin-wrap', html: '<span class="map-dot map-dot--pick"></span>', iconSize: [0, 0] }),
      title: 'Dacha joylashuvi',
    }).addTo(this.layer!);
    marker.on('dragend', () => {
      const p = marker.getLatLng();
      this.point.set({ lat: round(p.lat), lng: round(p.lng) });
    });
    if (!this.map!.getBounds().contains(at) || this.map!.getZoom() < 11) this.map!.setView(at, Math.max(this.map!.getZoom(), 13));
  }

  /** Centre the picker on a place (e.g. the chosen region) without setting a point. */
  centerOn(p: LatLng, zoom = 12) {
    this.map?.setView([p.lat, p.lng], zoom);
  }
}

/** ~10 m precision is plenty and keeps the stored numbers short. */
const round = (v: number) => Math.round(v * 10_000) / 10_000;

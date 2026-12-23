import { dachaPoint, shortSum } from '../../core/geo';
import { Dacha, LatLng } from '../../core/models';

export type MapMode = 'pins' | 'area' | 'pick';

export interface PinsInput {
  dachas: Dacha[];
  prices: Record<string, number>;
  muted: string[];
  selected: string | null;
  /** Fit the view to the pins when the set of dachas changed. */
  fit: boolean;
  /** Pan to the selected dacha if it is off screen. */
  pan: boolean;
}

export interface EngineOptions {
  mode: MapMode;
  still: boolean;
  center: LatLng;
  zoom: number;
  onSelect(id: string | null): void;
  onPoint(p: LatLng): void;
  /** The user dragged or zoomed: stop re-fitting the view on resize. */
  onUserMove(): void;
  /** The zoom level changed, so pins need regrouping. */
  onZoom(): void;
}

/** What the map component needs from Yandex or Leaflet. */
export interface MapEngine {
  drawPins(input: PinsInput): void;
  drawPoint(mode: 'area' | 'pick', point: LatLng | null): void;
  centerOn(p: LatLng, zoom: number): void;
  resize(): void;
  destroy(): void;
}

export interface PinGroup {
  /** Indexes into the dacha list. */
  items: number[];
}

/**
 * Groups pins that would overlap on screen; the selected one always stays on its own.
 * A group is compared and drawn at the average of its members, so what is drawn matches what was compared.
 */
export function groupPins(list: Dacha[], toPixel: (p: LatLng) => [number, number], selected: string | null): PinGroup[] {
  const groups: { at: [number, number]; sum: [number, number]; items: number[] }[] = [];
  list.forEach((d, i) => {
    const at = toPixel(dachaPoint(d));
    const near =
      d.id === selected
        ? undefined
        : groups.find(
            (g) => !g.items.some((j) => list[j].id === selected) && Math.abs(g.at[0] - at[0]) < 110 && Math.abs(g.at[1] - at[1]) < 48,
          );
    if (near) {
      near.items.push(i);
      near.sum = [near.sum[0] + at[0], near.sum[1] + at[1]];
      near.at = [near.sum[0] / near.items.length, near.sum[1] / near.items.length];
    } else groups.push({ at, sum: at, items: [i] });
  });
  return groups;
}

/** Average of a set of points: where a group's tag is drawn. */
export function centerOf(points: LatLng[]): LatLng {
  return {
    lat: points.reduce((a, p) => a + p.lat, 0) / points.length,
    lng: points.reduce((a, p) => a + p.lng, 0) / points.length,
  };
}

export function pinHtml(d: Dacha, price: number, selected: boolean, muted: boolean): string {
  const cls = ['map-pin', selected ? 'is-selected' : '', muted ? 'is-muted' : ''].join(' ');
  return `<span class="${cls}">${shortSum(price)} <small>so‘m</small></span>`;
}

export function groupHtml(count: number, from: number): string {
  return `<span class="map-pin map-pin--group"><b>${count}</b> ${shortSum(from)}+</span>`;
}

export const roundCoord = (v: number) => Math.round(v * 10_000) / 10_000;

/** Bounds of a set of points as [south-west, north-east]. */
export function boundsOf(points: LatLng[]): [LatLng, LatLng] {
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  return [
    { lat: Math.min(...lats), lng: Math.min(...lngs) },
    { lat: Math.max(...lats), lng: Math.max(...lngs) },
  ];
}

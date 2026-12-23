import type * as Leaflet from 'leaflet';
import { MAP_TILES } from '../../core/config';
import { dachaPoint } from '../../core/geo';
import { LatLng } from '../../core/models';
import { EngineOptions, MapEngine, PinsInput, centerOf, groupHtml, groupPins, pinHtml, roundCoord } from './engine';

/** Fallback map: Leaflet with CARTO tiles. */
export async function createLeafletEngine(el: HTMLElement, o: EngineOptions): Promise<MapEngine> {
  // Leaflet is CommonJS: production builds put its API on `default`, the dev server does not.
  const mod = (await import('leaflet')) as typeof Leaflet & { default?: typeof Leaflet };
  const L = mod.default ?? mod;
  const map = L.map(el, {
    center: [o.center.lat, o.center.lng],
    zoom: o.zoom,
    zoomControl: !o.still,
    dragging: !o.still,
    scrollWheelZoom: !o.still && o.mode === 'pins',
    doubleClickZoom: !o.still,
    touchZoom: !o.still,
    boxZoom: false,
    keyboard: !o.still,
  });
  L.tileLayer(MAP_TILES.url, { attribution: MAP_TILES.attribution, maxZoom: MAP_TILES.maxZoom, subdomains: MAP_TILES.subdomains }).addTo(map);
  map.attributionControl.setPrefix(false);
  const layer = L.layerGroup().addTo(map);
  map.on('click', (e: Leaflet.LeafletMouseEvent) => {
    if (o.mode === 'pick') o.onPoint({ lat: roundCoord(e.latlng.lat), lng: roundCoord(e.latlng.lng) });
    else if (o.mode === 'pins') o.onSelect(null);
  });
  map.on('dragstart', () => o.onUserMove());
  map.on('zoomend', () => o.onZoom());
  const ll = (p: LatLng): Leaflet.LatLngTuple => [p.lat, p.lng];

  return {
    drawPins({ dachas: list, prices, muted, selected, fit, pan }: PinsInput) {
      layer.clearLayers();
      const points = list.map((d) => dachaPoint(d));
      if (fit) {
        if (points.length === 1) map.setView(ll(points[0]), 12, { animate: false });
        else if (points.length) map.fitBounds(L.latLngBounds(points.map(ll)), { padding: [48, 48], maxZoom: 12, animate: false });
      }
      const groups = groupPins(list, (p) => {
        const px = map.latLngToLayerPoint(ll(p));
        return [px.x, px.y];
      }, selected);
      for (const g of groups) {
        if (g.items.length > 1) {
          const members = g.items.map((i) => ll(points[i]));
          const mid = centerOf(g.items.map((i) => points[i]));
          const from = Math.min(...g.items.map((i) => prices[list[i].id] ?? list[i].pricePerNight));
          const m = L.marker(ll(mid), {
            icon: L.divIcon({ className: 'map-pin-wrap', html: groupHtml(g.items.length, from), iconSize: [0, 0] }),
            title: `${g.items.length} ta dacha. Yaqinlashtirish`,
            riseOnHover: true,
          });
          m.on('click', (e) => {
            L.DomEvent.stopPropagation(e);
            o.onUserMove();
            map.fitBounds(L.latLngBounds(members), { padding: [56, 56], maxZoom: 15 });
          });
          m.addTo(layer);
          continue;
        }
        const i = g.items[0];
        const d = list[i];
        const m = L.marker(ll(points[i]), {
          icon: L.divIcon({ className: 'map-pin-wrap', html: pinHtml(d, prices[d.id] ?? d.pricePerNight, d.id === selected, muted.includes(d.id)), iconSize: [0, 0] }),
          title: d.name,
          riseOnHover: true,
          zIndexOffset: d.id === selected ? 1000 : 0,
        });
        m.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          o.onSelect(d.id);
        });
        m.addTo(layer);
      }
      const sel = list.findIndex((d) => d.id === selected);
      if (pan && sel >= 0 && !map.getBounds().pad(-0.1).contains(ll(points[sel]))) map.panTo(ll(points[sel]));
    },

    drawPoint(mode, point) {
      layer.clearLayers();
      if (!point) return;
      const at = ll(point);
      if (mode === 'area') {
        L.circle(at, { radius: 700, color: '#e0a800', weight: 2, fillColor: '#ffd21f', fillOpacity: 0.25 }).addTo(layer);
        L.marker(at, { icon: L.divIcon({ className: 'map-pin-wrap', html: '<span class="map-dot"></span>', iconSize: [0, 0] }), interactive: false }).addTo(layer);
        map.setView(at, 14);
        return;
      }
      const marker = L.marker(at, {
        draggable: true,
        icon: L.divIcon({ className: 'map-pin-wrap', html: '<span class="map-dot map-dot--pick"></span>', iconSize: [0, 0] }),
        title: 'Dacha joylashuvi',
      }).addTo(layer);
      marker.on('dragend', () => {
        const p = marker.getLatLng();
        o.onPoint({ lat: roundCoord(p.lat), lng: roundCoord(p.lng) });
      });
      if (!map.getBounds().contains(at) || map.getZoom() < 11) map.setView(at, Math.max(map.getZoom(), 13));
    },

    centerOn(p, zoom) {
      map.setView(ll(p), zoom);
    },
    resize() {
      map.invalidateSize();
    },
    destroy() {
      map.remove();
    },
  };
}

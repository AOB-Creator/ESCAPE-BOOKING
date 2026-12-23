import { YANDEX_MAPS } from '../../core/config';
import { dachaPoint } from '../../core/geo';
import { LatLng } from '../../core/models';
import { EngineOptions, MapEngine, PinsInput, boundsOf, centerOf, groupHtml, groupPins, pinHtml, roundCoord } from './engine';

/* Yandex Maps JS API 2.1 has no bundled types; this file is the only place that touches it. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Ymaps = any;

let loading: Promise<Ymaps> | null = null;

/** Loads the Yandex script once per page. Rejects if it cannot load within 12 s. */
export function loadYandexMaps(): Promise<Ymaps> {
  const w = window as unknown as { ymaps?: Ymaps };
  if (!YANDEX_MAPS.apiKey) return Promise.reject(new Error('no Yandex key'));
  loading ??= new Promise<Ymaps>((resolve, reject) => {
    const fail = (why: string) => {
      loading = null;
      reject(new Error(why));
    };
    const timer = setTimeout(() => fail('Yandex Maps timed out'), 12_000);
    const ready = () => w.ymaps.ready(() => { clearTimeout(timer); resolve(w.ymaps); }, () => fail('Yandex Maps failed'));
    if (w.ymaps?.ready) return ready();
    const s = document.createElement('script');
    s.src = `https://api-maps.yandex.ru/2.1/?apikey=${encodeURIComponent(YANDEX_MAPS.apiKey)}&lang=${YANDEX_MAPS.lang}`;
    s.async = true;
    s.onload = ready;
    s.onerror = () => {
      clearTimeout(timer);
      s.remove();
      fail('Yandex Maps unreachable');
    };
    document.head.appendChild(s);
  });
  return loading;
}

/** Clickable area of an HTML price tag drawn above its point (see .map-pin in styles.scss). */
function tagShape(text: string) {
  const half = Math.round((text.length * 7.6 + 26) / 2);
  return { type: 'Rectangle', coordinates: [[-half, -46], [half, 0]] };
}

export async function createYandexEngine(el: HTMLElement, o: EngineOptions): Promise<MapEngine> {
  const ymaps = await loadYandexMaps();
  const map = new ymaps.Map(
    el,
    { center: [o.center.lat, o.center.lng], zoom: o.zoom, controls: o.still ? [] : ['zoomControl'] },
    { yandexMapDisablePoiInteractivity: true },
  );
  if (!o.still) map.controls.get('zoomControl').options.set({ size: 'small', position: { left: 10, top: 10 } });
  if (o.still) map.behaviors.disable(['drag', 'scrollZoom', 'dblClickZoom', 'multiTouch', 'rightMouseButtonMagnifier']);
  else if (o.mode !== 'pins') map.behaviors.disable('scrollZoom');

  map.events.add('click', (e: Ymaps) => {
    if (o.mode === 'pick') {
      const [lat, lng] = e.get('coords');
      o.onPoint({ lat: roundCoord(lat), lng: roundCoord(lng) });
    } else if (o.mode === 'pins') o.onSelect(null);
  });
  map.events.add(['mousedown', 'multitouchstart', 'wheel'], () => o.onUserMove());
  map.events.add('boundschange', (e: Ymaps) => {
    if (e.get('newZoom') !== e.get('oldZoom')) o.onZoom();
  });

  const projection = map.options.get('projection');
  const at = (p: LatLng) => [p.lat, p.lng];
  const layout = (html: string) => ymaps.templateLayoutFactory.createClass(html);
  const noPopups = { hasBalloon: false, hasHint: true, openBalloonOnClick: false };

  const fitTo = (points: LatLng[], margin: number, maxZoom: number) => {
    if (points.length === 1) return map.setCenter(at(points[0]), Math.min(12, maxZoom), { duration: 0 });
    const [sw, ne] = boundsOf(points);
    return map
      .setBounds([at(sw), at(ne)], { checkZoomRange: true, zoomMargin: margin, duration: 0 })
      .then(() => map.getZoom() > maxZoom && map.setZoom(maxZoom, { duration: 0 }));
  };

  return {
    drawPins({ dachas: list, prices, muted, selected, fit, pan }: PinsInput) {
      map.geoObjects.removeAll();
      const points = list.map((d) => dachaPoint(d));
      if (fit && points.length) fitTo(points, 48, 12);
      const zoom = map.getZoom();
      const groups = groupPins(list, (p) => projection.toGlobalPixels(at(p), zoom), selected);
      for (const g of groups) {
        if (g.items.length > 1) {
          const members = g.items.map((i) => points[i]);
          const from = Math.min(...g.items.map((i) => prices[list[i].id] ?? list[i].pricePerNight));
          const html = groupHtml(g.items.length, from);
          const pm = new ymaps.Placemark(
            at(centerOf(members)),
            { hintContent: `${g.items.length} ta dacha. Yaqinlashtirish` },
            { ...noPopups, iconLayout: layout(html), iconShape: tagShape(`${g.items.length}  ${from}+`), zIndex: 500 },
          );
          pm.events.add('click', () => {
            o.onUserMove();
            fitTo(members, 56, 15);
          });
          map.geoObjects.add(pm);
          continue;
        }
        const i = g.items[0];
        const d = list[i];
        const price = prices[d.id] ?? d.pricePerNight;
        const html = pinHtml(d, price, d.id === selected, muted.includes(d.id));
        const pm = new ymaps.Placemark(at(points[i]), { hintContent: d.name }, {
          ...noPopups,
          iconLayout: layout(html),
          iconShape: tagShape(html.replace(/<[^>]+>/g, '')),
          zIndex: d.id === selected ? 1000 : 600,
        });
        pm.events.add('click', () => o.onSelect(d.id));
        map.geoObjects.add(pm);
      }
      const sel = list.findIndex((d) => d.id === selected);
      if (pan && sel >= 0) {
        const [[s, w], [n, e]] = map.getBounds();
        const p = points[sel];
        if (p.lat < s || p.lat > n || p.lng < w || p.lng > e) map.panTo(at(p));
      }
    },

    drawPoint(mode, point) {
      map.geoObjects.removeAll();
      if (!point) return;
      if (mode === 'area') {
        map.geoObjects.add(new ymaps.Circle([at(point), 700], {}, { fillColor: '#ffd21f40', strokeColor: '#e0a800', strokeWidth: 2, interactivityModel: 'default#transparent' }));
        map.geoObjects.add(new ymaps.Placemark(at(point), {}, { iconLayout: layout('<span class="map-dot"></span>'), hasBalloon: false, interactivityModel: 'default#transparent' }));
        map.setCenter(at(point), 14, { duration: 0 });
        return;
      }
      const pm = new ymaps.Placemark(at(point), { hintContent: 'Dacha joylashuvi' }, {
        draggable: true,
        hasBalloon: false,
        iconLayout: layout('<span class="map-dot map-dot--pick"></span>'),
        iconShape: { type: 'Circle', coordinates: [0, 0], radius: 18 },
      });
      pm.events.add('dragend', () => {
        const [lat, lng] = pm.geometry.getCoordinates();
        o.onPoint({ lat: roundCoord(lat), lng: roundCoord(lng) });
      });
      map.geoObjects.add(pm);
      const [[s, w], [n, e]] = map.getBounds();
      if (point.lat < s || point.lat > n || point.lng < w || point.lng > e || map.getZoom() < 11) {
        map.setCenter(at(point), Math.max(map.getZoom(), 13), { duration: 0 });
      }
    },

    centerOn(p, zoom) {
      map.setCenter(at(p), zoom, { duration: 200 });
    },
    resize() {
      map.container.fitToViewport();
    },
    destroy() {
      map.destroy();
    },
  };
}

import { environment } from '../../environments/environment';

/** Demo: no server, data in this browser, demo shortcuts (self-approve, everyone is admin). */
export const DEMO = !environment.server;

/**
 * Maps. Yandex is used when it loads; if its script cannot be reached the maps fall back to
 * Leaflet with the tiles below, so a map is always shown.
 *
 * The Yandex key is a browser key: it is visible in the page by design. Protect it in the Yandex
 * developer cabinet with an HTTP Referer restriction to the site's domains.
 */
export const YANDEX_MAPS = {
  apiKey: '57f97630-3056-4b08-9142-d4bda551295b',
  lang: 'uz_UZ',
};

/**
 * Fallback background: CARTO "Voyager" (OpenStreetMap data). Meant for light use only.
 */
export const MAP_TILES = {
  url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
  subdomains: 'abcd',
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>',
  maxZoom: 19,
};

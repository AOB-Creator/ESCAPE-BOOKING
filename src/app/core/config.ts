import { environment } from '../../environments/environment';

/** Demo: no server, data in this browser, demo shortcuts (self-approve, everyone is admin). */
export const DEMO = !environment.server;

/**
 * Map background. CARTO "Voyager": clean, light, no key needed; fine for launch and testing.
 * CARTO's free basemaps are meant for non-commercial and low-volume use, so before real traffic
 * switch to a keyed provider (Yandex Maps, MapTiler, Stadia…) by changing url/attribution here.
 */
export const MAP_TILES = {
  url: 'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
  subdomains: 'abcd',
  attribution:
    '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener">CARTO</a>',
  maxZoom: 19,
};

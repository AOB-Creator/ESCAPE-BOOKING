import { environment } from '../../environments/environment';

/** Demo: no server, data in this browser, demo shortcuts (self-approve, everyone is admin). */
export const DEMO = !environment.server;

/**
 * Map background. OpenStreetMap's own tiles are fine for testing and light use;
 * for real traffic switch to a tile provider (MapTiler, Stadia, Yandex…) per OSM's usage policy.
 */
export const MAP_TILES = {
  url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>',
  maxZoom: 18,
};

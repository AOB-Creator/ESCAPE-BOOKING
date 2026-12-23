/** Map helpers shared by the map views. No Angular imports. */
import { Dacha, LatLng, RegionId } from './models';

/** Rough centres, used when a listing has no point of its own yet. */
export const REGION_CENTERS: Record<RegionId, LatLng> = {
  chimyon: { lat: 41.55, lng: 70.03 },
  chorvoq: { lat: 41.62, lng: 69.96 },
  bostonliq: { lat: 41.59, lng: 70.08 },
  parkent: { lat: 41.29, lng: 69.68 },
  zomin: { lat: 39.75, lng: 68.4 },
};

/** Tashkent: the default map view when there is nothing to show. */
export const TASHKENT: LatLng = { lat: 41.3111, lng: 69.2797 };

/** Small stable offset from the id, so dachas without a point don't sit on top of each other. */
function jitter(id: string): LatLng {
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0;
  return { lat: ((h & 0xff) / 255 - 0.5) * 0.04, lng: (((h >> 8) & 0xff) / 255 - 0.5) * 0.04 };
}

/** Where to draw a dacha: its own point, or near its region's centre. */
export function dachaPoint(d: Pick<Dacha, 'id' | 'region' | 'location'>): LatLng {
  if (d.location) return d.location;
  const c = REGION_CENTERS[d.region];
  const j = jitter(d.id);
  return { lat: c.lat + j.lat, lng: c.lng + j.lng };
}

/** Compact price for map pins: "850 ming", "1,6 mln". */
export function shortSum(v: number): string {
  if (v >= 1_000_000) {
    const m = Math.round(v / 100_000) / 10;
    return `${String(m).replace('.', ',')} mln`;
  }
  return `${Math.round(v / 1000)} ming`;
}

import { AMENITY_LABELS, DACHA_TYPES, REGION_NAMES } from './data/mock-data';
import { Dacha } from './models';
import { PROVINCE } from './region-guides';
import { formatSum } from './util/format';

export const SITE_NAME = 'Escape';

export interface PageSeo {
  title: string;
  description: string;
  /** Absolute URL. */
  url: string;
  image?: string;
  /** schema.org objects for <script type="application/ld+json">. */
  jsonLd?: object[];
}

const clip = (s: string, n: number) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length <= n ? t : t.slice(0, n - 1).replace(/\s+\S*$/, '') + '…';
};

/** Absolute URL for a photo: uploads are stored as paths on our own domain. */
export const absolute = (origin: string, src: string) => (/^https?:\/\//.test(src) ? src : origin + (src.startsWith('/') ? '' : '/') + src);

/** Title, description and structured data for a public dacha page. */
export function dachaSeo(d: Dacha, origin: string): PageSeo {
  const region = REGION_NAMES[d.region];
  const type = DACHA_TYPES.find((t) => t.id === d.type)?.label ?? 'Dacha';
  const place = d.village && d.village !== region ? `${d.village}, ${region}` : region;
  const url = `${origin}/dacha/${d.id}`;
  const perks = d.amenities.slice(0, 4).map((a) => AMENITY_LABELS[a].toLowerCase()).join(', ');
  const description = clip(
    `${type} ${place}da: ${d.maxGuests} kishigacha, ${d.bedrooms} yotoqxona${perks ? ', ' + perks : ''}. ` +
      `Kechasi ${formatSum(d.pricePerNight)} dan. ${d.description}`,
    160,
  );
  const images = d.photos.slice(0, 6).map((p) => absolute(origin, p));
  const lodging: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'LodgingBusiness',
    '@id': url,
    name: d.name,
    description: clip(d.description, 500),
    url,
    image: images,
    address: { '@type': 'PostalAddress', addressLocality: d.village || region, addressRegion: PROVINCE[d.region], addressCountry: 'UZ' },
    priceRange: `${formatSum(d.pricePerNight)} – ${formatSum(Math.max(d.pricePerNight, d.weekendPrice))}`,
    currenciesAccepted: 'UZS',
    paymentAccepted: 'Payme, Click, Uzum, Bank kartasi',
    numberOfRooms: d.bedrooms,
    petsAllowed: false,
    amenityFeature: d.amenities.map((a) => ({ '@type': 'LocationFeatureSpecification', name: AMENITY_LABELS[a], value: true })),
    makesOffer: {
      '@type': 'Offer',
      price: d.pricePerNight,
      priceCurrency: 'UZS',
      availability: 'https://schema.org/InStock',
      url,
    },
  };
  // Map points are rounded for the public, so they are only approximate.
  if (d.location) lodging['geo'] = { '@type': 'GeoCoordinates', latitude: d.location.lat, longitude: d.location.lng };
  if (d.reviewsCount > 0)
    lodging['aggregateRating'] = { '@type': 'AggregateRating', ratingValue: d.rating.toFixed(2), reviewCount: d.reviewsCount, bestRating: 5, worstRating: 1 };
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Dachalar', item: `${origin}/home` },
      { '@type': 'ListItem', position: 2, name: region, item: `${origin}/results?region=${d.region}` },
      { '@type': 'ListItem', position: 3, name: d.name, item: url },
    ],
  };
  return {
    title: `${d.name} — ${place} · ${formatSum(d.pricePerNight)} dan | ${SITE_NAME}`,
    description,
    url,
    image: images[0],
    jsonLd: [lodging, crumbs],
  };
}

/** The site itself, for the home page. */
export function siteJsonLd(origin: string): object[] {
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'Organization',
      name: SITE_NAME,
      url: origin,
      logo: `${origin}/icon-512.png`,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: SITE_NAME,
      url: origin,
      inLanguage: 'uz',
    },
  ];
}

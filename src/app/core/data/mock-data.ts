import type { GuestType, HouseRules } from '../guest-types';
import { AmenityId, Dacha, DachaType, Region, RegionId } from '../models';
import { addDays, todayIso } from '../util/format';

/** Prototype imagery. Swap for real photos taken by the team. */
const img = (id: string, w = 900) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`;

export const PHOTOS = {
  hero: img('photo-1470770841072-f978cf4d019e', 2000),
  chimyon: img('photo-1464822759023-fed622ff2c3b'),
  chorvoq: img('photo-1439066615861-d1af74d74000'),
  bostonliq: img('photo-1501785888041-af3ef285b470'),
  zomin: img('photo-1448375240586-882707db888b'),
  parkent: img('photo-1500382017468-9049fed747ef'),
  house1: img('photo-1564013799919-ab600027ffc6'),
  house2: img('photo-1580587771525-78b9dba3b914'),
  house3: img('photo-1613490493576-7fde63acd811'),
  house4: img('photo-1600596542815-ffad4c1539a9'),
  house5: img('photo-1568605114967-8130f3a36994'),
  cabin1: img('photo-1449158743715-0a90ebb6d2d8'),
  cabin2: img('photo-1510798831971-661eb04b3739'),
  cottage: img('photo-1518780664697-55e3ad937233'),
  pool: img('photo-1571003123894-1f0594d2b5d9', 400),
  living: img('photo-1600585154340-be6161a56a0c', 400),
  bedroom: img('photo-1505691938895-1758d7feb511', 400),
  kitchen: img('photo-1600489000022-c2086d79f9d4', 400),
  yard: img('photo-1558036117-15d82a90b9b1', 400),
  sauna: img('photo-1583416750470-965b2707b355', 400),
  travel1: img('photo-1488646953014-85cb44e25828', 240),
  travel2: img('photo-1501785888041-af3ef285b470', 240),
  travel3: img('photo-1507525428034-b723cf961d3e', 240),
  travel4: img('photo-1469474968028-56623f02e42e', 240),
  travel5: img('photo-1500530855697-b586d89ba3ee', 240),
  travel6: img('photo-1504280390367-361c6d9f38f4', 240),
  travel7: img('photo-1530521954074-e64f6810b32d', 240),
  travel8: img('photo-1528127269322-539801943592', 240),
  travel9: img('photo-1533105079780-92b9be482077', 240),
  travel10: img('photo-1539635278303-d4002c07eae3', 240),
  welcome: img('photo-1564013799919-ab600027ffc6', 400),
};

export const REGIONS: Region[] = [
  { id: 'chimyon', name: 'Chimyon', fromTashkentKm: 85, photo: PHOTOS.chimyon },
  { id: 'chorvoq', name: 'Chorvoq', fromTashkentKm: 80, photo: PHOTOS.chorvoq },
  { id: 'bostonliq', name: 'Bo‘stonliq', fromTashkentKm: 70, photo: PHOTOS.bostonliq },
  { id: 'parkent', name: 'Parkent', fromTashkentKm: 50, photo: PHOTOS.parkent },
  { id: 'zomin', name: 'Zomin', fromTashkentKm: 250, photo: PHOTOS.zomin },
];

export const REGION_NAMES: Record<RegionId, string> = {
  chimyon: 'Chimyon',
  chorvoq: 'Chorvoq',
  bostonliq: 'Bo‘stonliq',
  parkent: 'Parkent',
  zomin: 'Zomin',
};

export const DACHA_TYPES: { id: DachaType | 'all'; label: string }[] = [
  { id: 'all', label: 'Barchasi' },
  { id: 'dacha', label: 'Dacha' },
  { id: 'kottej', label: 'Kottej' },
  { id: 'villa', label: 'Villa' },
  { id: 'shale', label: 'Shale' },
];

export const AMENITY_LABELS: Record<AmenityId, string> = {
  pool: 'Basseyn',
  heatedPool: 'Isitiladigan basseyn',
  kidsPool: 'Bolalar basseyni',
  jacuzzi: 'Jakuzi',
  sauna: 'Sauna',
  hammam: 'Hammom (bug‘ xona)',
  mangal: 'Mangal',
  kazan: 'Qozon-o‘choq',
  tandir: 'Tandir',
  tapchan: 'Tapchan',
  garden: 'Bog‘',
  kitchen: 'Oshxona',
  wifi: 'Wi-Fi',
  ac: 'Konditsioner',
  heating: 'Isitish tizimi',
  fireplace: 'Kamin',
  tv: 'Smart TV',
  washer: 'Kir yuvish mashinasi',
  parking: 'Avtoturargoh',
  generator: 'Generator',
  billiards: 'Bilyard',
  tableTennis: 'Stol tennisi',
  football: 'Futbol maydoni',
  volleyball: 'Voleybol',
  karaoke: 'Karaoke',
  gameConsole: 'PlayStation',
  boardGames: 'Stol o‘yinlari',
  playground: 'Bolalar maydonchasi',
  trampoline: 'Batut',
  mountainView: 'Tog‘ manzarasi',
  river: 'Daryo bo‘yi',
  lakeView: 'Suv ombori manzarasi',
};

/** How amenities are grouped in the host form, filters and the dacha page. */
export const AMENITY_GROUPS: { title: string; ids: AmenityId[] }[] = [
  { title: 'Basseyn va hordiq', ids: ['pool', 'heatedPool', 'kidsPool', 'jacuzzi', 'sauna', 'hammam'] },
  { title: 'Hovli va ovqat', ids: ['mangal', 'kazan', 'tandir', 'tapchan', 'garden', 'kitchen'] },
  { title: 'Uy ichida', ids: ['wifi', 'ac', 'heating', 'fireplace', 'tv', 'washer', 'parking', 'generator'] },
  { title: 'O‘yin va sport', ids: ['billiards', 'tableTennis', 'football', 'volleyball', 'karaoke', 'gameConsole', 'boardGames'] },
  { title: 'Bolalar uchun', ids: ['playground', 'trampoline'] },
  { title: 'Manzara', ids: ['mountainView', 'river', 'lakeView'] },
];

/** Amenities offered as quick filters, most-asked first. */
export const FILTER_AMENITIES: AmenityId[] = ['pool', 'heatedPool', 'sauna', 'jacuzzi', 'mangal', 'kazan', 'ac', 'wifi', 'billiards', 'tableTennis', 'football', 'playground', 'river', 'fireplace'];

const RULES = {
  quiet: 'Baland musiqa 23:00 gacha',
  noPets: 'Uy hayvonlari bilan kelib bo‘lmaydi',
  pets: 'Uy hayvonlari bilan mumkin',
  smoking: 'Chekish faqat hovlida',
  events: 'To‘y va katta tadbirlar oldindan kelishiladi',
  family: 'Faqat oilalar va tanish davralar',
};

const SEED_DACHAS: Dacha[] = [
  {
    id: 'chimyon-tog-dachasi',
    location: { lat: 41.548, lng: 70.012 },
    name: 'Chimyon Tog‘ Dachasi',
    region: 'chimyon',
    village: 'Chimyon',
    type: 'dacha',
    verified: true,
    rating: 4.9,
    reviewsCount: 128,
    ratings: { communication: 5.0, cleanliness: 4.9, location: 4.9, value: 4.7 },
    description:
      'Chimyon tog‘lari etagidagi keng dacha: ochiq basseyn, sauna, bilyard va tog‘ manzarali katta tapchan. Hovlida mangal va o‘choq bor, idish-tovoq to‘liq. Chimyon chang‘i bazasigacha 10 daqiqa.',
    photos: [PHOTOS.house1, PHOTOS.pool, PHOTOS.living, PHOTOS.sauna],
    photosTotal: 42,
    maxGuests: 12,
    bedrooms: 4,
    beds: 7,
    baths: 3,
    areaM2: 280,
    pricePerNight: 2_200_000,
    weekendPrice: 3_000_000,
    minNights: 1,
    deposit: 1_000_000,
    checkInTime: '14:00',
    checkOutTime: '12:00',
    amenities: ['pool', 'sauna', 'mangal', 'tapchan', 'billiards', 'wifi', 'kitchen', 'parking', 'mountainView', 'ac', 'kazan', 'tableTennis', 'tv', 'generator', 'garden'],
    rules: [RULES.quiet, RULES.noPets, RULES.smoking, RULES.events],
    host: { name: 'Bahodir', since: 2021, verified: true, responseMins: 10 },
  },
  {
    id: 'beldersoy-shale',
    location: { lat: 41.583, lng: 70.071 },
    name: 'Beldersoy Shale',
    region: 'chimyon',
    village: 'Beldersoy',
    type: 'shale',
    verified: true,
    rating: 4.8,
    reviewsCount: 64,
    ratings: { communication: 4.9, cleanliness: 4.9, location: 4.8, value: 4.6 },
    description:
      'Yog‘ochdan qurilgan ikki qavatli shale. Kamin, panorama oynalar va terassadan tog‘ ko‘rinishi. Qishda chang‘i, yozda sayr uchun qulay — kichik oila yoki do‘stlar uchun.',
    photos: [PHOTOS.cabin1, PHOTOS.living, PHOTOS.bedroom, PHOTOS.kitchen],
    photosTotal: 31,
    maxGuests: 6,
    bedrooms: 2,
    beds: 3,
    baths: 1,
    areaM2: 110,
    pricePerNight: 1_600_000,
    weekendPrice: 2_200_000,
    minNights: 2,
    deposit: 500_000,
    checkInTime: '15:00',
    checkOutTime: '12:00',
    amenities: ['fireplace', 'mountainView', 'mangal', 'wifi', 'kitchen', 'parking', 'heating', 'kazan', 'boardGames', 'garden'],
    rules: [RULES.quiet, RULES.pets, RULES.smoking],
    host: { name: 'Dilnoza', since: 2022, verified: true, responseMins: 15 },
  },
  {
    id: 'chorvoq-sohil-villa',
    location: { lat: 41.628, lng: 69.955 },
    name: 'Chorvoq Sohil Villa',
    region: 'chorvoq',
    village: 'Chorvoq',
    type: 'villa',
    verified: true,
    rating: 4.9,
    reviewsCount: 96,
    ratings: { communication: 4.9, cleanliness: 5.0, location: 5.0, value: 4.6 },
    description:
      'Chorvoq suv omboriga 5 daqiqalik yo‘ldagi zamonaviy villa. Isitiladigan basseyn, sauna, karaoke zal va bolalar maydonchasi. Katta oila yoki korporativ dam olish uchun.',
    photos: [PHOTOS.house3, PHOTOS.pool, PHOTOS.living, PHOTOS.yard],
    photosTotal: 58,
    maxGuests: 16,
    bedrooms: 6,
    beds: 10,
    baths: 4,
    areaM2: 450,
    pricePerNight: 4_500_000,
    weekendPrice: 6_000_000,
    minNights: 2,
    deposit: 2_000_000,
    checkInTime: '14:00',
    checkOutTime: '12:00',
    amenities: ['heatedPool', 'pool', 'sauna', 'karaoke', 'billiards', 'playground', 'mangal', 'wifi', 'kitchen', 'parking', 'mountainView', 'jacuzzi', 'kidsPool', 'ac', 'tv', 'gameConsole', 'tableTennis', 'football', 'generator', 'washer'],
    rules: [RULES.quiet, RULES.noPets, RULES.events],
    host: { name: 'Sherzod', since: 2020, verified: true, responseMins: 5 },
  },
  {
    id: 'burchmulla-kottej',
    location: { lat: 41.593, lng: 70.165 },
    name: 'Burchmulla Oilaviy Kottej',
    region: 'chorvoq',
    village: 'Burchmulla',
    type: 'kottej',
    verified: true,
    rating: 4.7,
    reviewsCount: 53,
    ratings: { communication: 4.8, cleanliness: 4.7, location: 4.8, value: 4.7 },
    description:
      'Burchmulla qishlog‘idagi shinam kottej: kichik basseyn, mevali bog‘ va tapchan. Chorvoq va Nanay sharsharasiga yaqin. Oilaviy dam olish uchun sokin joy.',
    photos: [PHOTOS.house5, PHOTOS.pool, PHOTOS.bedroom, PHOTOS.yard],
    photosTotal: 27,
    maxGuests: 8,
    bedrooms: 3,
    beds: 5,
    baths: 2,
    areaM2: 160,
    pricePerNight: 1_900_000,
    weekendPrice: 2_600_000,
    minNights: 1,
    deposit: 700_000,
    checkInTime: '14:00',
    checkOutTime: '12:00',
    amenities: ['pool', 'mangal', 'tapchan', 'playground', 'wifi', 'kitchen', 'parking', 'kidsPool', 'kazan', 'ac', 'volleyball', 'trampoline', 'garden'],
    rules: [RULES.quiet, RULES.family, RULES.noPets],
    host: { name: 'Nodira', since: 2023, verified: true, responseMins: 20 },
  },
  {
    id: 'yusufxona-kottej',
    location: { lat: 41.528, lng: 70.085 },
    name: 'Yusufxona Kottej',
    region: 'bostonliq',
    village: 'Yusufxona',
    type: 'kottej',
    verified: true,
    rating: 4.8,
    reviewsCount: 87,
    ratings: { communication: 4.8, cleanliness: 4.8, location: 4.7, value: 4.8 },
    description:
      'Yusufxonadagi katta kottej: basseyn, sauna, bilyard va bolalar maydonchasi. Ikki oila birga dam olishi uchun alohida qavatlar bor.',
    photos: [PHOTOS.house4, PHOTOS.pool, PHOTOS.sauna, PHOTOS.living],
    photosTotal: 39,
    maxGuests: 12,
    bedrooms: 5,
    beds: 8,
    baths: 3,
    areaM2: 320,
    pricePerNight: 2_800_000,
    weekendPrice: 3_600_000,
    minNights: 1,
    deposit: 1_000_000,
    checkInTime: '14:00',
    checkOutTime: '12:00',
    amenities: ['pool', 'sauna', 'billiards', 'playground', 'mangal', 'tapchan', 'wifi', 'kitchen', 'parking', 'hammam', 'ac', 'tableTennis', 'tv', 'washer', 'lakeView'],
    rules: [RULES.quiet, RULES.noPets, RULES.smoking, RULES.events],
    host: { name: 'Rustam', since: 2021, verified: true, responseMins: 10 },
  },
  {
    id: 'bogiston-dacha',
    location: { lat: 41.602, lng: 69.905 },
    name: 'Bog‘iston Bog‘ Dachasi',
    region: 'bostonliq',
    village: 'Bog‘iston',
    type: 'dacha',
    verified: false,
    rating: 4.6,
    reviewsCount: 41,
    ratings: { communication: 4.7, cleanliness: 4.5, location: 4.7, value: 4.8 },
    description:
      'Mevali bog‘ ichidagi oddiy va qulay dacha. Basseyn, katta tapchan va mangal. Narxi hamyonbop — do‘stlar davrasi uchun yaxshi tanlov.',
    photos: [PHOTOS.cottage, PHOTOS.pool, PHOTOS.yard, PHOTOS.kitchen],
    photosTotal: 18,
    maxGuests: 10,
    bedrooms: 3,
    beds: 6,
    baths: 1,
    areaM2: 140,
    pricePerNight: 1_400_000,
    weekendPrice: 1_900_000,
    minNights: 1,
    deposit: 500_000,
    checkInTime: '13:00',
    checkOutTime: '11:00',
    amenities: ['pool', 'mangal', 'tapchan', 'kitchen', 'parking', 'kazan', 'tandir', 'garden', 'ac'],
    rules: [RULES.quiet, RULES.pets],
    host: { name: 'Jasur', since: 2024, verified: true, responseMins: 30 },
  },
  {
    id: 'sijjak-daryo-boyi',
    location: { lat: 41.655, lng: 70.105 },
    name: 'Sijjak Daryo Bo‘yi',
    region: 'bostonliq',
    village: 'Sijjak',
    type: 'dacha',
    verified: true,
    rating: 4.7,
    reviewsCount: 35,
    ratings: { communication: 4.9, cleanliness: 4.6, location: 4.9, value: 4.6 },
    description:
      'Pskem daryosi bo‘yidagi kichik dacha. Suv shovqini, so‘ri-tapchan va mangal. Basseyn yo‘q, lekin daryo yonida — tabiat sevuvchilar uchun.',
    photos: [PHOTOS.cabin2, PHOTOS.yard, PHOTOS.bedroom, PHOTOS.kitchen],
    photosTotal: 22,
    maxGuests: 6,
    bedrooms: 2,
    beds: 4,
    baths: 1,
    areaM2: 90,
    pricePerNight: 900_000,
    weekendPrice: 1_300_000,
    minNights: 1,
    deposit: 300_000,
    checkInTime: '14:00',
    checkOutTime: '12:00',
    amenities: ['river', 'tapchan', 'mangal', 'kitchen', 'parking', 'mountainView', 'kazan', 'boardGames', 'garden'],
    rules: [RULES.quiet, RULES.pets, RULES.smoking],
    host: { name: 'Gulnora', since: 2022, verified: true, responseMins: 25 },
  },
  {
    id: 'parkent-bog-dacha',
    location: { lat: 41.295, lng: 69.677 },
    name: 'Parkent Bog‘ Dachasi',
    region: 'parkent',
    village: 'Parkent',
    type: 'dacha',
    verified: true,
    rating: 4.6,
    reviewsCount: 58,
    ratings: { communication: 4.7, cleanliness: 4.6, location: 4.4, value: 4.9 },
    description:
      'Toshkentdan bir soatlik yo‘ldagi bog‘ dachasi. Basseyn, bolalar maydonchasi va katta hovli — dam olish kuni uchun yaqin va qulay.',
    photos: [PHOTOS.house2, PHOTOS.pool, PHOTOS.yard, PHOTOS.living],
    photosTotal: 24,
    maxGuests: 10,
    bedrooms: 3,
    beds: 6,
    baths: 2,
    areaM2: 180,
    pricePerNight: 1_000_000,
    weekendPrice: 1_500_000,
    minNights: 1,
    deposit: 500_000,
    checkInTime: '14:00',
    checkOutTime: '12:00',
    amenities: ['pool', 'playground', 'mangal', 'tapchan', 'wifi', 'kitchen', 'parking', 'trampoline', 'kidsPool', 'football', 'ac', 'tv'],
    rules: [RULES.quiet, RULES.noPets, RULES.family],
    host: { name: 'Akmal', since: 2023, verified: true, responseMins: 15 },
  },
  {
    id: 'zomin-archazor',
    location: { lat: 39.712, lng: 68.385 },
    name: 'Zomin Archazor Shale',
    region: 'zomin',
    village: 'Zomin',
    type: 'shale',
    verified: true,
    rating: 4.8,
    reviewsCount: 47,
    ratings: { communication: 4.9, cleanliness: 4.8, location: 4.9, value: 4.6 },
    description:
      'Zomin archazorlari orasidagi shale. Toza tog‘ havosi, kamin va sauna. Toshkentdan uzoqroq, shuning uchun kamida 2 kecha bron qilinadi.',
    photos: [PHOTOS.cabin2, PHOTOS.sauna, PHOTOS.living, PHOTOS.bedroom],
    photosTotal: 29,
    maxGuests: 8,
    bedrooms: 3,
    beds: 5,
    baths: 2,
    areaM2: 150,
    pricePerNight: 1_200_000,
    weekendPrice: 1_600_000,
    minNights: 2,
    deposit: 500_000,
    checkInTime: '15:00',
    checkOutTime: '12:00',
    amenities: ['fireplace', 'sauna', 'mountainView', 'mangal', 'kitchen', 'parking', 'heating', 'tandir', 'boardGames', 'tv'],
    rules: [RULES.quiet, RULES.pets, RULES.smoking],
    host: { name: 'Farrux', since: 2022, verified: true, responseMins: 40 },
  },
];

/** Extra photos (interiors, pool, mangal) so every seed dacha has a full gallery. */
const ROOMS = {
  living: ['photo-1600607687939-ce8a6c25118c', 'photo-1600210492486-724fe5c67fb0', 'photo-1560448204-e02f11c3d0e2', 'photo-1522708323590-d24dbb6b0267', 'photo-1502672260266-1c1ef2d93688', 'photo-1493809842364-78817add7ffb', 'photo-1583847268964-b28dc8f51f92', 'photo-1600121848594-d8644e57abab'],
  bedroom: ['photo-1616594039964-ae9021a400a0', 'photo-1540518614846-7eded433c457', 'photo-1600566752355-35792bedcfea', 'photo-1595526114035-0d45ed16cfbf', 'photo-1617104678098-de229db51175', 'photo-1631049307264-da0ec9d70304'],
  kitchen: ['photo-1484154218962-a197022b5858', 'photo-1600566753190-17f0baa2a6c3', 'photo-1556911220-bff31c812dba'],
  bath: ['photo-1584622650111-993a426fbf0a', 'photo-1552321554-5fefe8c9ef14', 'photo-1600607687644-c7171b42498f'],
  outside: ['photo-1505843513577-22bb7d21e455', 'photo-1576013551627-0cc20b96c2a7', 'photo-1595877244574-e90ce41ce089', 'photo-1600585154526-990dced4db0d'],
};

/** The listing's own photos first, then a stable mix of rooms: 11–15 photos per dacha. */
function fullGallery(own: string[], i: number): string[] {
  const pick = (list: string[], n: number) => Array.from({ length: n }, (_, k) => img(list[(i * 3 + k) % list.length], 1600));
  const more = [
    ...pick(ROOMS.living, 2 + (i % 2)),
    ...pick(ROOMS.bedroom, 2 + (i % 3 === 0 ? 1 : 0)),
    ...pick(ROOMS.kitchen, 1),
    ...pick(ROOMS.bath, 1 + (i % 2)),
    ...pick(ROOMS.outside, 2),
  ];
  const ownBig = own.map((u) => u.replace(/w=\d+/, 'w=1600'));
  return [...new Set([...ownBig, ...more])];
}

/** Demo discounts: most seed dachas have a few cheaper nights in the coming weeks. */
const DEMO_DEAL_PCT = [12, 15, 0, 25, 10, 29, 0, 20, 16];
function demoDeals(i: number): Record<string, number> | undefined {
  const pct = DEMO_DEAL_PCT[i % DEMO_DEAL_PCT.length];
  if (!pct) return undefined;
  const first = addDays(todayIso(), 2 + ((i * 3) % 9));
  return { [first]: pct, [addDays(first, 1)]: pct, [addDays(first, 8)]: Math.max(10, pct - 5) };
}

/** Demo variety: some dachas take only families, some everyone, a few are for companies. */
const DEMO_GUESTS: { guestTypes: GuestType[]; houseRules: HouseRules }[] = [
  { guestTypes: ['family'], houseRules: { alcohol: false, pets: false, marriageCert: true } },
  { guestTypes: ['family', 'men', 'women', 'mixed', 'corporate'], houseRules: { alcohol: true, pets: false, marriageCert: false } },
  { guestTypes: ['family', 'women'], houseRules: { alcohol: false, pets: true, marriageCert: false } },
  { guestTypes: ['family', 'men', 'corporate'], houseRules: { alcohol: true, pets: false, marriageCert: false } },
];

/** Demo holiday prices: New Year's Eve and Navro‘z cost more at every other dacha. */
function demoPrices(d: Dacha, i: number): Record<string, number> | undefined {
  if (i % 2) return undefined;
  const today = todayIso();
  const next = (mmdd: string) => {
    const y = Number(today.slice(0, 4));
    return `${y}-${mmdd}` >= today ? `${y}-${mmdd}` : `${y + 1}-${mmdd}`;
  };
  const up = (v: number) => Math.round((v * 1.5) / 100_000) * 100_000;
  return { [next('12-31')]: up(d.weekendPrice), [next('03-20')]: up(d.weekendPrice), [next('03-21')]: up(d.weekendPrice) };
}

export const DACHAS: Dacha[] = SEED_DACHAS.map((d, i) => {
  const photos = fullGallery(d.photos, i);
  const deals = demoDeals(i);
  const prices = demoPrices(d, i);
  return { ...d, photos, photosTotal: photos.length, ...DEMO_GUESTS[i % DEMO_GUESTS.length], ...(deals ? { deals } : {}), ...(prices ? { prices } : {}) };
});

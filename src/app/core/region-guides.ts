import { AMENITY_LABELS, REGIONS, REGION_NAMES } from './data/mock-data';
import { AmenityId, Dacha, RegionId } from './models';
import { formatSum } from './util/format';

/** Province, for addresses in structured data. */
export const PROVINCE: Record<RegionId, string> = {
  chimyon: 'Toshkent viloyati',
  chorvoq: 'Toshkent viloyati',
  bostonliq: 'Toshkent viloyati',
  parkent: 'Toshkent viloyati',
  zomin: 'Jizzax viloyati',
};

interface Guide {
  /** Page heading. */
  h1: string;
  /** Opening paragraph. */
  lead: string;
  highlights: { title: string; text: string }[];
  season: string;
  road: string;
  /** Region-specific questions; price, booking and payment questions are added from live data. */
  faq: { q: string; a: string }[];
}

/** Region page copy. Plain facts only; numbers about listings are computed in `regionPage`. */
export const REGION_GUIDES: Record<RegionId, Guide> = {
  chimyon: {
    h1: 'Chimyondagi dachalar',
    lead:
      'Chimyon — Toshkentga eng yaqin tog‘ dam olish maskani. Qishda chang‘i va qor, yozda salqin havo, tog‘ yo‘laklari va keng hovlili dachalar. Oila, do‘stlar davrasi yoki jamoa bilan dam olish uchun qulay.',
    highlights: [
      { title: 'Tog‘ havosi', text: 'Yozda shahardan bir necha daraja salqin, kechqurun gulxan va mangal uchun ayni joy.' },
      { title: 'Qishki dam olish', text: 'Yaqin atrofda chang‘i va snoubord yonbag‘irlari, qorli manzaralar.' },
      { title: 'Yurish yo‘laklari', text: 'Tog‘ etaklari bo‘ylab piyoda sayr, otda sayr va manzarali nuqtalar.' },
    ],
    season: 'Yil bo‘yi: dekabr–mart qish mavsumi, iyun–avgust salqin yoz. Bayram va dam olish kunlari dachalar tez band bo‘ladi — oldindan bron qiling.',
    road: 'Toshkentdan taxminan 85 km, mashinada 1,5–2 soat (Chirchiq va G‘azalkent orqali). Qishda yo‘l qorli bo‘lishi mumkin.',
    faq: [
      { q: 'Chimyonga qishda borsa bo‘ladimi?', a: 'Ha. Ko‘p dachalarda isitish tizimi, kamin yoki sauna bor. Filtrlardan “Kamin” yoki “Sauna”ni tanlang, e’londa “Isitish tizimi” borligini tekshiring.' },
    ],
  },
  chorvoq: {
    h1: 'Chorvoq bo‘yidagi dachalar',
    lead:
      'Chorvoq suv ombori — yozgi dam olishning asosiy manzili. Moviy suv, tog‘lar manzarasi, qirg‘oqqa yaqin dachalar va basseynli kottejlar. Yusufxona, Burchmulla va atrofdagi qishloqlarda.',
    highlights: [
      { title: 'Suv bo‘yi', text: 'Yozda suzish, qayiq va katamaranda sayr, qirg‘oqda dam olish.' },
      { title: 'Manzara', text: 'Ko‘p dachalardan suv ombori va tog‘lar ko‘rinadi — e’lonlarda “Suv ombori manzarasi” va “Tog‘ manzarasi”ga qarang.' },
      { title: 'Chimyonga yaqin', text: 'Bir safarda tog‘ va suvni birga ko‘rish mumkin.' },
    ],
    season: 'Asosiy mavsum — iyun–sentyabr. Bahor va kuzda tinch va arzonroq; qishda isitiladigan uylarni tanlang.',
    road: 'Toshkentdan taxminan 80 km, mashinada 1,5–2 soat.',
    faq: [
      { q: 'Dachadan suvgacha qancha masofa?', a: 'Har bir e’londa xarita bor: dacha sahifasida joylashuvni ko‘ring. Aniq manzil to‘lovdan keyin “Bronlarim”da va Yandex Navigatorda chiqadi.' },
    ],
  },
  bostonliq: {
    h1: 'Bo‘stonliqdagi dachalar',
    lead:
      'Bo‘stonliq tumani — tog‘ daryolari, bog‘lar va tinch qishloqlar. Shovqinsiz dam olish, katta hovli, tapchan va mangal qidirayotganlar uchun.',
    highlights: [
      { title: 'Daryo va bog‘lar', text: 'Soy bo‘yidagi dachalar, mevali bog‘lar va salqin soyalar.' },
      { title: 'Tabiat', text: 'Ugom-Chotqol milliy bog‘i hududiga yaqin: tog‘ yo‘laklari va manzarali joylar.' },
      { title: 'Oilaviy dam olish', text: 'Bolalar maydonchasi, basseyn va keng hovlili uylar ko‘p.' },
    ],
    season: 'Aprel–oktyabr eng qulay. Yozda soy bo‘yidagi uylar ayniqsa talab yuqori.',
    road: 'Toshkentdan taxminan 70 km, mashinada 1–1,5 soat.',
    faq: [
      { q: 'Bolalar bilan borsa bo‘ladimi?', a: 'Ha. Filtrlardan “Bolalar maydonchasi”ni tanlang; “Bolalar basseyni” bor-yo‘qligini e’londa ko‘ring va dacha qoidalarini o‘qing.' },
    ],
  },
  parkent: {
    h1: 'Parkentdagi dachalar',
    lead:
      'Parkent — Toshkentga eng yaqin dacha hududi. Tog‘ etaklari, mevali bog‘lar va qisqa yo‘l: shanba-yakshanba yoki bir kecha dam olish uchun qulay.',
    highlights: [
      { title: 'Yaqin', text: 'Yo‘lga kam vaqt ketadi — juma kechqurun chiqib, dam olishni to‘liq o‘tkazasiz.' },
      { title: 'Bog‘lar', text: 'Mevali bog‘lar, toza havo va keng hovlilar.' },
      { title: 'Ko‘rgazmali joylar', text: 'Tuman hududidagi “Quyosh” majmuasi va tog‘ etaklariga sayr.' },
    ],
    season: 'Bahordan kuzgacha; yozda basseynli uylarga talab yuqori.',
    road: 'Toshkentdan taxminan 50 km, mashinada 1 soatga yaqin.',
    faq: [
      { q: 'Bir kechaga bron qilsa bo‘ladimi?', a: 'Ko‘p dachalarda eng kam muddat 1 kecha. Har bir e’londa “Kamida” qatorida ko‘rsatilgan.' },
    ],
  },
  zomin: {
    h1: 'Zomindagi dachalar va kottejlar',
    lead:
      'Zomin — archazorlar, toza tog‘ havosi va Zomin milliy bog‘i. Uzoqroq safar, ammo bir necha kunlik tinch dam olish uchun arziydi.',
    highlights: [
      { title: 'Archazor', text: 'Archa o‘rmonlari va tog‘ havosi — sog‘liq uchun dam olishni izlaganlarga.' },
      { title: 'Milliy bog‘', text: 'Tog‘ yo‘laklari, manzarali dovonlar va sayr joylari.' },
      { title: 'Uzoq dam olish', text: 'Yo‘l uzoq, shuning uchun 2–3 kechaga bron qilish qulayroq.' },
    ],
    season: 'May–oktyabr eng qulay; yozda ham salqin. Qishda yo‘l va ob-havoni oldindan bilib oling.',
    road: 'Toshkentdan taxminan 250 km, Jizzax viloyatida. Mashinada 3,5–4 soat.',
    faq: [
      { q: 'Zominga necha kecha borgan ma’qul?', a: 'Yo‘l uzoqligi uchun kamida 2 kecha tavsiya qilinadi. Narx kechalar soniga qarab bron oynasida hisoblanadi.' },
    ],
  },
};

export interface RegionPage {
  id: RegionId;
  name: string;
  km: number;
  guide: Guide;
  count: number;
  minPrice: number;
  /** Most common amenities and how many listings have each. */
  perks: { id: AmenityId; label: string; n: number }[];
  faq: { q: string; a: string }[];
}

const COUNTED: AmenityId[] = ['pool', 'heatedPool', 'sauna', 'jacuzzi', 'mangal', 'tapchan', 'river', 'mountainView', 'lakeView', 'playground', 'billiards', 'fireplace'];

/** Region copy plus figures from the listings that are live there now. */
export function regionPage(id: RegionId, dachas: Dacha[]): RegionPage {
  const here = dachas.filter((d) => d.region === id);
  const name = REGION_NAMES[id];
  const guide = REGION_GUIDES[id];
  const minPrice = here.length ? Math.min(...here.map((d) => d.pricePerNight)) : 0;
  const maxGuests = here.length ? Math.max(...here.map((d) => d.maxGuests)) : 0;
  const perks = COUNTED.map((a) => ({ id: a, label: AMENITY_LABELS[a], n: here.filter((d) => d.amenities.includes(a)).length }))
    .filter((p) => p.n > 0)
    .sort((a, b) => b.n - a.n)
    .slice(0, 5);
  const faq = [
    ...(here.length
      ? [
          {
            q: `${name}da dacha ijarasi qancha turadi?`,
            a: `Hozir ${here.length} ta e’lon bor, narxlar kechasiga ${formatSum(minPrice)} dan. Juma va shanba kechalari odatda qimmatroq; aniq summa sanalarni tanlaganingizda hisoblanadi.`,
          },
          { q: 'Nechta kishi sig‘adi?', a: `${name}dagi dachalar ${maxGuests} kishigacha qabul qiladi. Mehmonlar sonini qidiruvda kiriting — mos kelmaydiganlar ko‘rsatilmaydi.` },
        ]
      : []),
    ...guide.faq,
    {
      q: 'Bron va to‘lov qanday?',
      a: 'Sanalarni tanlang va Payme, Click, Uzum yoki bank kartasi bilan to‘lang. Pul uy egasiga mehmon kelgach o‘tkaziladi; bekor qilish shartlari har bir dacha sahifasida yozilgan. Har bronda 1% dan 3% gacha keshbek hamyoningizga qaytadi.',
    },
  ];
  return { id, name, km: REGIONS.find((r) => r.id === id)?.fromTashkentKm ?? 0, guide, count: here.length, minPrice, perks, faq };
}

/** schema.org for a region page: breadcrumbs, the listings and the questions. */
export function regionJsonLd(p: RegionPage, dachas: Dacha[], origin: string): object[] {
  const url = `${origin}/results?region=${p.id}`;
  return [
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Dachalar', item: `${origin}/home` },
        { '@type': 'ListItem', position: 2, name: p.name, item: url },
      ],
    },
    {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: p.guide.h1,
      itemListElement: dachas
        .filter((d) => d.region === p.id)
        .map((d, i) => ({ '@type': 'ListItem', position: i + 1, url: `${origin}/dacha/${d.id}`, name: d.name })),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: p.faq.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })),
    },
  ];
}

const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** Title and description for a region page. */
export function regionMeta(p: RegionPage): { title: string; description: string } {
  return {
    title: `${p.guide.h1} — ${p.count ? `${p.count} ta e’lon, ` : ''}narxlar va onlayn bron · Escape`,
    description:
      `${p.name}: ${p.count ? `${p.count} ta dacha, kechasi ${formatSum(p.minPrice)} dan. ` : ''}` +
      (p.perks.length ? `${cap(p.perks.slice(0, 3).map((x) => x.label.toLowerCase()).join(', '))}. ` : '') +
      `Toshkentdan ${p.km} km. Onlayn bron va to‘lov, 3% gacha keshbek.`,
  };
}

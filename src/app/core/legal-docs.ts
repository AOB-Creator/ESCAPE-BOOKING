/**
 * Legal texts shown at /legal/:id. DRAFTS: to be reviewed by a lawyer and
 * filled with the company details (the [bracketed] parts) before launch.
 * When a text changes in substance, bump its version in legal.ts.
 */
import { CANCEL_TIERS } from './cancellation';
import { HOST_OFFER_VERSION, TERMS_VERSION } from './legal';
import { COMMISSION } from './pricing';

/** Shows the "draft" notice on every legal page. Set to false once a lawyer has approved the texts. */
export const LEGAL_DRAFT = true;

export const COMPANY = {
  name: '[Kompaniya nomi] MChJ',
  tin: '[STIR]',
  address: '[Yuridik manzil]',
  phone: '[Telefon]',
  email: '[E-pochta]',
  telegram: '[Telegram]',
};

export type LegalId = 'terms' | 'privacy' | 'host-offer' | 'cancellation';

export interface LegalSection {
  title: string;
  /** Paragraphs; a line starting with "• " is shown as a list item. */
  body: string[];
}

export interface LegalDoc {
  id: LegalId;
  title: string;
  version: string;
  intro: string;
  sections: LegalSection[];
}

const pct = (share: number) => `${Math.round(share * 100)}%`;
const commission = pct(COMMISSION);
const hostShare = pct(1 - COMMISSION);

const cancellationRules = CANCEL_TIERS.map((t, i) => {
  const next = CANCEL_TIERS[i - 1];
  if (i === 0) return `• Kelishdan ${t.daysBefore} kun yoki undan oldin bekor qilinsa — to‘langan summaning ${pct(t.refundShare)} qismi qaytariladi.`;
  if (t.daysBefore === 0) return `• Kelishga ${next.daysBefore} kundan kam qolganda — pul qaytarilmaydi${t.refundShare ? ` (${pct(t.refundShare)})` : ''}.`;
  return `• Kelishdan ${t.daysBefore}–${next.daysBefore - 1} kun oldin — ${pct(t.refundShare)} qismi qaytariladi.`;
});

const requisites: LegalSection = {
  title: 'Rekvizitlar',
  body: [
    COMPANY.name,
    `STIR: ${COMPANY.tin}`,
    `Manzil: ${COMPANY.address}`,
    `Telefon: ${COMPANY.phone} · E-pochta: ${COMPANY.email} · Telegram: ${COMPANY.telegram}`,
  ],
};

export const LEGAL_DOCS: Record<LegalId, LegalDoc> = {
  terms: {
    id: 'terms',
    title: 'Foydalanish shartlari',
    version: TERMS_VERSION,
    intro:
      'Ushbu shartlar Escape platformasi (sayt va ilova) orqali dachalarni bron qilish bo‘yicha ommaviy oferta hisoblanadi. ' +
      'Tizimga kirishda “Roziman” belgisini qo‘yish orqali siz ushbu shartlarni to‘liq qabul qilasiz.',
    sections: [
      {
        title: '1. Umumiy qoidalar',
        body: [
          `Escape (${COMPANY.name}) — dacha egalari (“uy egasi”) va dam oluvchilar (“mehmon”) o‘rtasidagi vositachi platforma.`,
          'Dacha bilan bog‘liq xizmatni uy egasi ko‘rsatadi. Escape bron qilish, to‘lovni qabul qilish va uni uy egasiga o‘tkazishni uy egasining agenti sifatida tashkil qiladi.',
          'Shartlar O‘zbekiston Respublikasi qonunchiligiga muvofiq tuzilgan.',
        ],
      },
      {
        title: '2. Ro‘yxatdan o‘tish',
        body: [
          'Platformadan 18 yoshdan oshgan shaxslar foydalanishi mumkin.',
          'Kirish telefon raqamiga yuborilgan SMS kod orqali amalga oshiriladi. Raqamingiz va kodni boshqalarga bermang: shu raqamdan qilingan harakatlar siz tomoningizdan qilingan hisoblanadi.',
        ],
      },
      {
        title: '3. Bron va to‘lov',
        body: [
          'Narxlar so‘mda ko‘rsatiladi va to‘lov paytida server tomonidan hisoblanadi. Dam olish kunlari (juma va shanba kechalari) narxi alohida bo‘lishi mumkin.',
          'To‘lov hamkor to‘lov tashkiloti sahifasida amalga oshiriladi (Payme, Click, Uzum, Uzcard/Humo). Escape karta ma’lumotlaringizni saqlamaydi.',
          'Bron to‘lov tizimi to‘lovni tasdiqlaganidan keyin kuchga kiradi. To‘lov kutilayotganda sanalar 15 daqiqa siz uchun band turadi; shu vaqtda to‘lanmasa, bron bekor bo‘ladi.',
          'Depozit (bo‘lsa) joyida uy egasiga to‘lanadi va dachaga zarar yetkazilmagan bo‘lsa, ketishda qaytariladi.',
        ],
      },
      {
        title: '4. Bekor qilish',
        body: [...cancellationRules, 'Batafsil: “Bekor qilish qoidasi” sahifasi.'],
      },
      {
        title: '5. Mehmonning majburiyatlari',
        body: [
          '• Dacha qoidalariga (mehmonlar soni, shovqin vaqti, chekish va boshqalar) rioya qilish.',
          '• Bronda ko‘rsatilganidan ko‘p mehmon olib kelmaslik.',
          '• Mulkka yetkazilgan zarar uchun uy egasi oldida javob berish.',
        ],
      },
      {
        title: '6. Bonus ballar',
        body: [
          'Har bir to‘langan bron uchun ball beriladi. Ball mehmon dachaga yetib kelgach hisobga tushadi; bron bekor qilinsa, ball berilmaydi.',
          'Ballar pul emas, naqdga almashtirilmaydi va boshqa shaxsga o‘tkazilmaydi. Escape dastur shartlarini oldindan e’lon qilib o‘zgartirishi mumkin.',
        ],
      },
      {
        title: '7. Javobgarlik',
        body: [
          'Dachaning holati, e’londagi ma’lumotlarning to‘g‘riligi va xizmat sifati uchun uy egasi javobgar. Escape e’lonlarni joylashdan oldin tekshiradi, ammo ularni kafolatlamaydi.',
          'Dacha e’londagidan jiddiy farq qilsa yoki uy egasi bronni bajarmasa, 24 soat ichida qo‘llab-quvvatlash xizmatiga murojaat qiling: Escape pulni qaytarish yoki muqobil dacha topishda yordam beradi.',
        ],
      },
      {
        title: '8. Nizolar',
        body: [
          'Nizolar avval muzokara yo‘li bilan hal qilinadi. Kelishuvga erishilmasa, nizo O‘zbekiston Respublikasi qonunchiligiga muvofiq sudda ko‘riladi.',
        ],
      },
      requisites,
    ],
  },

  privacy: {
    id: 'privacy',
    title: 'Maxfiylik siyosati',
    version: TERMS_VERSION,
    intro:
      'Bu siyosat Escape qaysi shaxsga doir ma’lumotlaringizni, nima uchun to‘plashi va qanday himoya qilishini tushuntiradi. ' +
      '“Shaxsga doir ma’lumotlar to‘g‘risida”gi O‘zbekiston Respublikasi Qonuniga muvofiq tuzilgan.',
    sections: [
      {
        title: '1. Qanday ma’lumotlar to‘planadi',
        body: [
          '• Telefon raqami va ism.',
          '• Bronlar: dacha, sanalar, mehmonlar soni, summa, to‘lov holati.',
          '• Uy egalari uchun: e’lon ma’lumotlari, rasmlar va to‘lov qabul qilish rekvizitlari.',
          '• Texnik ma’lumotlar: kirish vaqti, qurilma turi, xatolar haqida yozuvlar.',
          'Bank kartasi ma’lumotlari Escape’da saqlanmaydi: ular faqat to‘lov tashkilotida qayta ishlanadi.',
        ],
      },
      {
        title: '2. Maqsadlar',
        body: [
          '• Tizimga kirish va hisobni himoya qilish.',
          '• Bronni rasmiylashtirish, to‘lovni qabul qilish, pulni qaytarish va uy egasiga o‘tkazish.',
          '• Bonus ballarini hisoblash.',
          '• Qo‘llab-quvvatlash va nizolarni hal qilish, qonun talablarini bajarish.',
        ],
      },
      {
        title: '3. Kimga beriladi',
        body: [
          '• Uy egasiga — bron tasdiqlangach, ismingiz va telefon raqamingiz (siz bilan bog‘lanishi uchun).',
          '• To‘lov tashkilotiga — to‘lov va qaytarish uchun zarur ma’lumotlar.',
          '• SMS xizmati provayderiga — kirish kodini yuborish uchun telefon raqami.',
          '• Davlat organlariga — faqat qonunda belgilangan hollarda.',
          'Ma’lumotlar reklama maqsadida uchinchi shaxslarga sotilmaydi.',
        ],
      },
      {
        title: '4. Saqlash',
        body: [
          'O‘zbekiston fuqarolarining shaxsga doir ma’lumotlari O‘zbekiston Respublikasi hududidagi serverlarda saqlanadi.',
          'Ma’lumotlar hisobingiz faol bo‘lgan davrda va undan keyin qonunchilikda (jumladan buxgalteriya va soliq hisobi uchun) talab qilinadigan muddat davomida saqlanadi.',
        ],
      },
      {
        title: '5. Sizning huquqlaringiz',
        body: [
          'Siz o‘z ma’lumotlaringiz bilan tanishish, ularni tuzatish, qayta ishlashga roziligingizni qaytarib olish va hisobni o‘chirishni so‘rashingiz mumkin. ' +
            `Buning uchun ${COMPANY.email} yoki ${COMPANY.telegram} orqali murojaat qiling; so‘rov 30 kun ichida ko‘rib chiqiladi.`,
        ],
      },
      requisites,
    ],
  },

  'host-offer': {
    id: 'host-offer',
    title: 'Uy egalari uchun oferta (agentlik shartnomasi)',
    version: HOST_OFFER_VERSION,
    intro:
      'Ushbu oferta Escape (agent) va o‘z dachasini platformada joylovchi shaxs (uy egasi, printsipal) o‘rtasidagi agentlik shartnomasi hisoblanadi. ' +
      'Birinchi e’lonni yuborishda “Qabul qilaman” belgisini qo‘yish ofertani to‘liq qabul qilishni anglatadi.',
    sections: [
      {
        title: '1. Shartnoma predmeti',
        body: [
          'Uy egasi Escape’ga o‘z nomidan va o‘z hisobidan mehmonlarni jalb qilish, bronlarni rasmiylashtirish va mehmonlardan to‘lovni qabul qilishni topshiradi.',
          'Dacha bo‘yicha xizmatni (turar joy berish) uy egasi o‘zi ko‘rsatadi va bu xizmat uchun mehmon oldida javobgar.',
        ],
      },
      {
        title: '2. Agent haqi',
        body: [
          `Escape haqi — har bir bron summasining ${commission}. Uy egasiga ${hostShare} o‘tkaziladi.`,
          'To‘lov tizimi komissiyasi Escape haqi hisobidan qoplanadi va uy egasining ulushidan ushlanmaydi.',
        ],
      },
      {
        title: '3. Pulni o‘tkazish',
        body: [
          'Mehmon to‘lagan pul to‘lov tashkilotida saqlanadi va mehmon dachaga yetib kelgach (uy egasi “Mehmon keldi” deb tasdiqlaganda yoki ketish kuni avtomatik) uy egasining ko‘rsatgan karta yoki hisob raqamiga o‘tkaziladi.',
          'Mehmon bronni bekor qilsa, qaytarilmagan summa ham shu tartibda — 90% uy egasiga — bo‘linadi.',
        ],
      },
      {
        title: '4. Uy egasining majburiyatlari',
        body: [
          '• E’londa haqiqiy rasm, narx, manzil va qoidalarni ko‘rsatish.',
          '• Band kunlarni kalendarda o‘z vaqtida yopish: Escape orqali bron qilingan sanani boshqa mehmonga bermaslik.',
          '• Mehmonni bronda ko‘rsatilgan sanada, e’londagi holatda qabul qilish.',
          '• O‘z daromadi bo‘yicha soliqlarni qonunchilikka muvofiq mustaqil to‘lash.',
        ],
      },
      {
        title: '5. Uy egasi bronni bekor qilsa',
        body: [
          'Uy egasi bronni bekor qilsa, mehmonga to‘langan summa to‘liq (100%) qaytariladi, uy egasiga hech narsa o‘tkazilmaydi.',
          'Asossiz yoki takroriy bekor qilishlar e’lonni vaqtincha to‘xtatish yoki o‘chirishga asos bo‘ladi.',
        ],
      },
      {
        title: '6. E’lonlarni tekshirish',
        body: [
          'Escape har bir e’lonni joylashdan oldin tekshiradi va sababini ko‘rsatgan holda rad etishi yoki keyinchalik yashirishi mumkin (masalan, mehmonlardan shikoyat tushganda).',
        ],
      },
      {
        title: '7. Muddat va bekor qilish',
        body: [
          'Shartnoma muddatsiz. Uy egasi e’lonlarini o‘chirib, istalgan vaqtda shartnomani bekor qilishi mumkin; bunda allaqachon to‘langan bronlar bajarilishi shart.',
          `Escape oferta shartlarini o‘zgartirishi mumkin: yangi tahrir kuchga kirishidan kamida 10 kun oldin uy egasiga xabar beriladi.`,
        ],
      },
      requisites,
    ],
  },

  cancellation: {
    id: 'cancellation',
    title: 'Bekor qilish qoidasi',
    version: TERMS_VERSION,
    intro: 'Bron “Bronlarim” bo‘limida bekor qilinadi. Qaytariladigan summa bekor qilingan kunga bog‘liq.',
    sections: [
      { title: 'Mehmon bekor qilsa', body: [...cancellationRules, 'Kelish kunidan boshlab bronni ilova orqali bekor qilib bo‘lmaydi — uy egasi bilan bog‘laning.'] },
      {
        title: 'Uy egasi bekor qilsa',
        body: ['Mehmonga to‘langan summa to‘liq (100%) qaytariladi.'],
      },
      {
        title: 'Pul qachon qaytadi',
        body: [
          'Qaytarish to‘lov qilingan karta yoki hamyonga yuboriladi. Bank va to‘lov tizimiga qarab pul odatda 1–3 ish kunida, ba’zan 10 kungacha tushadi.',
          'Bronga berilgan bonus ballar bekor qilinganda hisobdan olib tashlanadi.',
        ],
      },
      {
        title: 'Alohida holatlar',
        body: [
          'Dacha e’londagidan jiddiy farq qilsa yoki uy egasi sizni qabul qilmasa, 24 soat ichida qo‘llab-quvvatlash xizmatiga yozing — vaziyat alohida ko‘rib chiqiladi.',
        ],
      },
    ],
  },
};

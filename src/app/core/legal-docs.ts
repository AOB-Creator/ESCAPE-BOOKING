/**
 * Legal texts shown at /legal/:id. DRAFTS: to be reviewed by a lawyer and
 * filled with the company details (the [bracketed] parts) before launch.
 * When a text changes in substance, bump its version in legal.ts.
 */
import { CANCEL_TIERS } from './cancellation';
import { HOST_OFFER_VERSION, TERMS_VERSION } from './legal';
import { MAX_REDEEM_SHARE, TIERS, WELCOME_BONUS } from './loyalty';
import { COMMISSION, FOUNDER_COMMISSION, FOUNDER_HOSTS, FOUNDER_MONTHS } from './pricing';
import { ITEM_MIN_SUBTOTAL, PRIZES, prizeOdds } from './prize-wheel';

/** Shows the "draft" notice on every legal page. Set to false once a lawyer has approved the texts. */
export const LEGAL_DRAFT = true;

export const COMPANY = {
  name: '[Kompaniya nomi] MChJ',
  tin: '[STIR]',
  address: '[Yuridik manzil]',
  phone: '[Telefon]',
  email: '[E-pochta]',
  telegram: '[Telegram]',
  bank: '[Bank nomi]',
  account: '[Hisob raqami]',
  mfo: '[MFO]',
  director: '[Rahbar F.I.Sh.]',
};

export type LegalId = 'terms' | 'privacy' | 'host-offer' | 'cancellation' | 'wheel';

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
const sum = (n: number) => `${n.toLocaleString('ru-RU').replace(/\u00a0|,/g, ' ')} so‘m`;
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

/** With bank details: for the host offer, where money changes hands. */
const requisitesFull: LegalSection = {
  title: requisites.title,
  body: [...requisites.body, `Bank: ${COMPANY.bank} · H/r: ${COMPANY.account} · MFO: ${COMPANY.mfo}`, `Rahbar: ${COMPANY.director}`],
};

export const LEGAL_DOCS: Record<LegalId, LegalDoc> = {
  terms: {
    id: 'terms',
    title: 'Foydalanuvchi ofertasi (mehmonlar uchun)',
    version: TERMS_VERSION,
    intro:
      `Ushbu hujjat ${COMPANY.name} (“Escape”) tomonidan Escape platformasi orqali dachalarni bron qilmoqchi bo‘lgan har qanday jismoniy shaxsga qaratilgan ommaviy oferta hisoblanadi ` +
      '(O‘zbekiston Respublikasi Fuqarolik kodeksining 367-moddasi). Ofertani qabul qilish (aksept) shartnomani yozma shaklda tuzishga tenglashtiriladi (Fuqarolik kodeksining 370-moddasi, “Elektron tijorat to‘g‘risida”gi Qonun).',
    sections: [
      {
        title: '1. Atamalar',
        body: [
          '• Platforma — Escape sayti, mobil ilovasi va ular orqali ko‘rsatiladigan xizmatlar.',
          '• Mehmon (Foydalanuvchi) — ofertani qabul qilgan va platformada ro‘yxatdan o‘tgan 18 yoshga to‘lgan jismoniy shaxs.',
          '• Uy egasi — dachaning mulkdori yoki unga qonuniy egalik qiluvchi shaxs, platformada e’lon joylagan va Escape bilan agentlik shartnomasini tuzgan.',
          '• E’lon — dacha haqidagi ma’lumotlar sahifasi: rasmlar, narxlar, qulayliklar, qoidalar, sig‘im va bo‘sh sanalar.',
          '• Bron — mehmon tomonidan tanlangan dachada aniq sanalarga joy band qilinishi va uning to‘lovi.',
          '• Turar joy shartnomasi — dachadan qisqa muddat foydalanish to‘g‘risida mehmon va uy egasi o‘rtasida tuziladigan shartnoma.',
          '• Bron summasi — bronni tasdiqlash vaqtida platforma ko‘rsatgan va mehmon to‘laydigan umumiy summa.',
        ],
      },
      {
        title: '2. Shartnoma predmeti',
        body: [
          '2.1. Escape mehmonga platformadan foydalanish imkonini beradi: dachalarni qidirish, solishtirish, bron qilish, to‘lov qilish va bronni boshqarish.',
          '2.2. Turar joy shartnomasi mehmon va uy egasi o‘rtasida tuziladi. Escape uning tarafi emas va dacha bo‘yicha xizmatni ko‘rsatmaydi: u uy egasining agenti sifatida bronni rasmiylashtiradi, uning nomidan to‘lovni qabul qiladi va uy egasiga o‘tkazadi.',
          '2.3. Mehmonning Escape orqali to‘lagan summasi uy egasiga to‘langan hisoblanadi: mehmonning to‘lov majburiyati shu paytdan bajarilgan bo‘ladi.',
          '2.4. Platformadan foydalanish mehmon uchun bepul. Escape haqini uy egasi to‘laydi va u bron summasi ichida bo‘ladi: mehmondan qo‘shimcha xizmat haqi olinmaydi.',
        ],
      },
      {
        title: '3. Ofertani qabul qilish',
        body: [
          '3.1. Mehmon kirish sahifasida shartlar va Maxfiylik siyosatiga rozilik belgisini qo‘yib, telefon raqamiga yuborilgan SMS kodni kiritganda yoki raqamini Telegram orqali tasdiqlaganda oferta to‘liq va so‘zsiz qabul qilingan hisoblanadi.',
          '3.2. SMS kod mehmonning oddiy elektron imzosi hisoblanadi. Shu kod bilan kirilgan hisobdan qilingan harakatlar mehmon tomonidan qilingan deb tan olinadi.',
          '3.3. Rozilik berilgan sana va hujjat tahriri tizimda saqlanadi va nizolarda dalil sifatida ishlatiladi.',
        ],
      },
      {
        title: '4. Hisob va xavfsizlik',
        body: [
          '4.1. Mehmon o‘ziga tegishli telefon raqamini va haqiqiy ismini ko‘rsatadi. Boshqa shaxs nomidan ro‘yxatdan o‘tish taqiqlanadi.',
          '4.2. Mehmon SMS kodni hech kimga bermaydi. Raqam yo‘qolsa yoki hisobga begona kirganini sezsa, darhol qo‘llab-quvvatlash xizmatiga xabar beradi.',
          '4.3. Escape shartlar buzilganda, firibgarlik belgilari aniqlanganda yoki qonunda belgilangan hollarda hisobni to‘xtatib qo‘yishi mumkin. To‘langan bronlar bo‘yicha mehmonning qonuniy huquqlari saqlanadi.',
        ],
      },
      {
        title: '5. Bron qilish tartibi',
        body: [
          '5.1. Mehmon dachani, sanalarni va mehmonlar sonini tanlaydi. Platforma bron summasini, bekor qilish shartlarini va dacha qoidalarini to‘lovdan oldin ko‘rsatadi.',
          '5.2. “Bron qilish” bosilgach, sanalar 15 daqiqa mehmon uchun band turadi. Shu vaqt ichida to‘lov qilinmasa, bron avtomatik bekor bo‘ladi.',
          '5.3. Bron to‘lov tashkiloti to‘lovni tasdiqlagan paytdan tuzilgan hisoblanadi. Shu paytdan turar joy shartnomasi e’londagi shartlar asosida tuzilgan bo‘ladi va bron “Bronlarim” bo‘limida ko‘rinadi.',
          '5.4. Dachaning aniq manzili, xaritadagi nuqtasi va uy egasining telefoni to‘lovdan keyin ko‘rsatiladi.',
          '5.4-1. To‘langan bron yonida 4 xonali kelish kodi ko‘rsatiladi. Mehmon kodni uy egasiga uyga kirib, dacha e’londagidek ekanini ko‘rgach aytadi. Dacha e’londagidan jiddiy farq qilsa yoki uy egasi qo‘shimcha pul talab qilsa, mehmon kodni bermasdan 8.3-bandga muvofiq Escape’ga murojaat qiladi.',
          '5.5. Bronni rasmiylashtirgan mehmon u bilan kelgan barcha shaxslar (jumladan, voyaga yetmaganlar) uchun shartlarga rioya qilish bo‘yicha javob beradi.',
        ],
      },
      {
        title: '6. Narx va to‘lov',
        body: [
          '6.1. Narxlar O‘zbekiston so‘mida ko‘rsatiladi. Ish kunlari va dam olish kunlari (juma va shanba kechalari) narxi har xil bo‘lishi mumkin. Bron summasi to‘lov paytida serverda qayta hisoblanadi va shu summa yakuniy hisoblanadi.',
          '6.2. To‘lov litsenziyaga ega to‘lov tashkilotlari orqali (Payme, Click, Uzum, Uzcard, Humo va boshqalar) amalga oshiriladi. Escape bank kartasi ma’lumotlarini olmaydi va saqlamaydi.',
          '6.3. To‘lovni tasdiqlovchi elektron chek qonunchilikda belgilangan tartibda beriladi.',
          '6.4. E’londagi narxda aniq texnik xato bo‘lsa (masalan, nol tushib qolgan), Escape yoki uy egasi bronni bekor qilishi mumkin. Bunda to‘langan summa to‘liq qaytariladi va mehmonga bu haqda xabar beriladi.',
          '6.5. Depozit (agar e’londa ko‘rsatilgan bo‘lsa) joyida uy egasiga to‘lanadi. Mulkka zarar yetkazilmagan bo‘lsa, u ketish vaqtida qaytariladi. Depozit masalalari mehmon va uy egasi o‘rtasida hal qilinadi.',
        ],
      },
      {
        title: '7. Joylashish va ketish',
        body: [
          '7.1. Kelish va ketish vaqtlari e’londa yoki dacha qoidalarida ko‘rsatiladi. Kechikib kelish yoki erta ketish bron summasini kamaytirmaydi.',
          '7.2. Uy egasi joylashishda shaxsni tasdiqlovchi hujjat ko‘rsatishni so‘rashi mumkin. Chet el fuqarolari qonunchilikda belgilangan tartibda vaqtincha ro‘yxatga qo‘yiladi: buning uchun mehmon pasport ma’lumotlarini uy egasiga beradi.',
          '7.3. Dachada bronda ko‘rsatilganidan ko‘p kishi qolishi yoki tunashi uchun uy egasining roziligi kerak. Uy egasi ruxsatsiz ortiqcha mehmonlarni qabul qilmasligi mumkin, bunda pul qaytarilmaydi.',
        ],
      },
      {
        title: '8. Bekor qilish va pulni qaytarish',
        body: [
          '8.1. Mehmon bronni “Bronlarim” bo‘limida bekor qila oladi. Qaytariladigan summa bekor qilingan kunga bog‘liq:',
          ...cancellationRules,
          '8.2. Uy egasi bronni bekor qilsa yoki mehmonni qabul qilmasa, to‘langan summa to‘liq (100%) qaytariladi.',
          '8.3. Dacha e’londagidan jiddiy farq qilsa (masalan, va’da qilingan basseyn ishlamaydi, sig‘im yoki xonalar soni kam, yashash uchun xavfli holat), mehmon kelish kunidan ketish kunining ertasigacha “Bronlarim” bo‘limidagi “Muammo bor” tugmasi orqali murojaat qiladi va operator so‘raganda rasm yoki video yuboradi. Murojaat qilingandan keyin uy egasiga to‘lov Escape qaroriga qadar o‘tkazilmaydi. Escape uy egasining tushuntirishini oladi va 3 ish kuni ichida qisman yoki to‘liq qaytarish yoki muqobil dacha taklif qilish haqida qaror qabul qiladi.',
          '8.4. Qaytarish to‘lov qilingan karta yoki hamyonga yuboriladi. Bank va to‘lov tizimiga qarab pul odatda 1–3 ish kunida, ba’zan 10 ish kunigacha tushadi.',
          '8.5. Mehmon ushbu bo‘limdagi asoslarga ko‘ra pulini qaytarib olishi uning qonunda belgilangan iste’molchi huquqlarini cheklamaydi.',
        ],
      },
      {
        title: '9. Mehmonning majburiyatlari',
        body: [
          '• Dacha qoidalariga (mehmonlar soni, sukunat vaqti, chekish, uy hayvonlari, tadbirlar) rioya qilish.',
          '• Mulkdan ehtiyotkorlik bilan foydalanish va yetkazilgan zararni qonunchilikka muvofiq to‘liq qoplash.',
          '• Basseyn, sauna, mangal, gaz va elektr jihozlaridan xavfsizlik qoidalariga rioya qilib foydalanish; bolalarni kattalar nazoratisiz qoldirmaslik.',
          '• Dachada qonunga zid harakatlarga yo‘l qo‘ymaslik, qo‘shnilarning tinchligini buzmaslik.',
          '• Platforma orqali topilgan dacha uchun to‘lovni platformadan tashqarida qilmaslik. Bunday to‘lovlar uchun Escape javob bermaydi va ular bu oferta bilan himoyalanmaydi.',
          '• Sharhda faqat haqiqiy taassurotni yozish: haqorat, yolg‘on va shaxsiy ma’lumotlarni oshkor qilish taqiqlanadi.',
        ],
      },
      {
        title: '10. Keshbek',
        body: [
          `10.1. Ro‘yxatdan o‘tgan mehmonning hamyoniga ${sum(WELCOME_BONUS)} sovg‘a keshbek yoziladi.`,
          `10.2. Har bir to‘langan bron uchun mehmon karta orqali to‘lagan summaning foizi miqdorida keshbek hisoblanadi. Foiz mehmonning yakunlangan dam olishlari soniga bog‘liq: ${TIERS.map((t, i) => `${i === TIERS.length - 1 ? `${i + 1}-va keyingi bronlar` : `${i + 1}-bron`} — ${pct(t.rate)}`).join(', ')}.`,
          '10.3. Keshbek dam olish yakunlangach (uy egasi mehmon kelganini tasdiqlaganda yoki ketish kunida) hamyonga tushadi. Bekor qilingan bron uchun keshbek berilmaydi.',
          `10.4. Hamyondagi mablag‘ bilan keyingi bronning ${pct(MAX_REDEEM_SHARE)} igacha qismini to‘lash mumkin. Bron bekor qilinsa, hamyondan ishlatilgan summa karta orqali to‘langan summa bilan bir xil ulushda hamyonga qaytariladi.`,
          '10.5. Keshbek pul mablag‘i yoki elektron pul emas, Escape’dagi bronlar uchun chegirma hisoblanadi: naqd pulga almashtirilmaydi, meros qilib olinmaydi va boshqa shaxsga o‘tkazilmaydi.',
          '10.5-1. To‘langan har bir bron uchun mehmon “Omad barabani” aksiyasida bir marta bepul ishtirok etadi. Aksiya shartlari, sovg‘alar va yutish ehtimollari “Aksiya qoidalari” hujjatida belgilangan.',
          '10.6. Firibgarlik yo‘li bilan olingan keshbek bekor qilinadi. Escape dastur shartlarini kamida 10 kun oldin xabar berib o‘zgartirishi mumkin; hamyondagi mablag‘ saqlanadi.',
        ],
      },
      {
        title: '11. Escape’ning majburiyatlari va javobgarligi',
        body: [
          '11.1. Escape: platformaning ishlashini ta’minlaydi; e’lonlarni joylashdan oldin tekshiradi; to‘lovni xavfsiz qabul qiladi va qaytarishlarni ushbu ofertaga muvofiq amalga oshiradi; mehmonning murojaatlariga 24 soat ichida javob beradi; shaxsga doir ma’lumotlarni qonunga muvofiq himoya qiladi.',
          '11.2. Dachaning holati, e’londagi ma’lumotlarning to‘g‘riligi, xavfsizligi va turar joy xizmati sifati uchun uy egasi javob beradi. Escape e’lonni tekshirgani uning to‘g‘riligiga kafolat emas, ammo Escape 8.3-bandda belgilangan tartibda mehmonga yordam beradi.',
          '11.3. Escape uchinchi shaxslar (to‘lov tashkilotlari, bank, aloqa operatorlari, internet provayderlar) faoliyatidagi uzilishlar uchun, agar ularda Escape’ning aybi bo‘lmasa, javob bermaydi.',
          '11.4. Qonunchilikda boshqacha belgilanmagan bo‘lsa, Escape’ning bitta bron bo‘yicha javobgarligi mehmon shu bron uchun to‘lagan summa bilan cheklanadi. Bu cheklov Escape’ning qasddan yoki qo‘pol ehtiyotsizlik bilan yetkazgan zarariga va iste’molchilarning qonunda kafolatlangan huquqlariga taalluqli emas.',
        ],
      },
      {
        title: '12. Fors-major',
        body: [
          'Tomonlar yengib bo‘lmaydigan kuch holatlari (tabiiy ofat, sel, yer qimirlashi, yong‘in, epidemiya, davlat organlarining yo‘llarni yopish yoki harakatni cheklash to‘g‘risidagi qarorlari va boshqalar) tufayli majburiyatlarni bajarmaganlik uchun javob bermaydi. Bunday holatda bron bekor qilinadi va to‘langan summa to‘liq qaytariladi.',
        ],
      },
      {
        title: '13. Shaxsga doir ma’lumotlar va xabarnomalar',
        body: [
          '13.1. Ofertani qabul qilib, mehmon “Shaxsga doir ma’lumotlar to‘g‘risida”gi Qonunga muvofiq o‘z ma’lumotlarini Maxfiylik siyosatida ko‘rsatilgan maqsadlarda qayta ishlashga rozilik beradi.',
          '13.2. Bron, to‘lov va bekor qilish haqidagi xabarlar SMS, ilova ichidagi bildirishnoma yoki mehmon ko‘rsatgan boshqa aloqa vositasi orqali yuboriladi va yuborilgan kuni yetkazilgan hisoblanadi.',
          '13.3. Reklama xabarlari faqat mehmonning alohida roziligi bilan yuboriladi va istalgan vaqtda rad etilishi mumkin.',
        ],
      },
      {
        title: '14. Intellektual mulk',
        body: [
          'Platformaning dizayni, dasturiy ta’minoti, nomi va logotipi Escape’ga tegishli. Platforma materiallarini tijorat maqsadida nusxalash, avtomatik yig‘ish (parsing) va tarqatish Escape’ning yozma roziligisiz taqiqlanadi.',
        ],
      },
      {
        title: '15. Nizolarni hal qilish',
        body: [
          '15.1. Nizolar avval muzokara yo‘li bilan hal qilinadi. Mehmon e’tirozini (pretenziyasini) bron raqami va dalillar bilan qo‘llab-quvvatlash xizmatiga yoki rekvizitlarda ko‘rsatilgan manzilga yuboradi; Escape unga 10 ish kuni ichida yozma javob beradi.',
          '15.2. Kelishuvga erishilmasa, nizo O‘zbekiston Respublikasi qonunchiligiga muvofiq sudda ko‘rib chiqiladi. Iste’molchi sifatida mehmon qonunda belgilangan sudlovga taalluqlilik bo‘yicha da’vo qilish huquqini saqlaydi.',
          '15.3. Ushbu ofertaga O‘zbekiston Respublikasi qonunchiligi qo‘llaniladi.',
        ],
      },
      {
        title: '16. Ofertani o‘zgartirish va yakuniy qoidalar',
        body: [
          '16.1. Escape ofertani o‘zgartirishi mumkin. Yangi tahrir platformada e’lon qilinadi va e’lon qilinganidan 10 kun o‘tgach kuchga kiradi; mehmon keyingi kirishda yangi tahrirni qabul qiladi.',
          '16.2. Allaqachon to‘langan bronlarga bron qilingan vaqtdagi tahrir qo‘llaniladi, agar yangi tahrir mehmon uchun qulayroq bo‘lmasa.',
          '16.3. Mehmon istalgan vaqtda hisobini o‘chirishni so‘rab shartnomani bekor qilishi mumkin. To‘langan va hali tugamagan bronlar bo‘yicha majburiyatlar bajarilgunga qadar saqlanadi.',
          '16.4. Ofertaning biror bandi haqiqiy emas deb topilsa, qolgan bandlar o‘z kuchini saqlaydi.',
          '16.5. Oferta o‘zbek tilida tuzilgan. Boshqa tildagi tarjima bilan farq bo‘lsa, o‘zbek tilidagi matn ustun turadi.',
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
          '• Telefon raqami va ism. Telegram orqali kirsangiz — Telegram foydalanuvchi ID raqamingiz ham.',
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
          '• Telegram orqali kirishni tanlasangiz, raqamingizni Telegram tasdiqlaydi; biz undan faqat siz yuborgan raqam, ism va Telegram ID ni olamiz.',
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
      `Ushbu hujjat ${COMPANY.name} (“Escape”, “Agent”) tomonidan o‘z dachasini Escape platformasida qisqa muddatli ijaraga bermoqchi bo‘lgan shaxslarga (“Uy egasi”, “Printsipal”) qaratilgan ommaviy oferta hisoblanadi ` +
      '(O‘zbekiston Respublikasi Fuqarolik kodeksining 367-moddasi). Uy egasi birinchi e’lonni yuborishda “Qabul qilaman” belgisini qo‘yganda oferta to‘liq va so‘zsiz qabul qilingan hisoblanadi (370-modda) va agentlik shartnomasi yozma shaklda tuzilgan bo‘ladi.',
    sections: [
      {
        title: '1. Atamalar',
        body: [
          '• Uy egasi — dachaning mulkdori yoki uni ijaraga berish huquqiga ega bo‘lgan jismoniy shaxs, yakka tartibdagi tadbirkor yoki yuridik shaxs.',
          '• Mehmon — platforma orqali dachani bron qilgan shaxs.',
          '• E’lon — uy egasi platformada joylagan dacha sahifasi. E’lon uy egasining mehmonlarga e’lon shartlari asosida turar joy shartnomasini tuzish taklifi hisoblanadi.',
          '• Bron summasi — mehmon bron uchun to‘lagan umumiy summa.',
          '• Agent haqi — ushbu shartnoma bo‘yicha Escape’ga to‘lanadigan haq.',
          '• Kabinet — uy egasining platformadagi shaxsiy bo‘limi (e’lonlar, kalendar, bronlar, hisob-kitoblar).',
        ],
      },
      {
        title: '2. Shartnoma predmeti',
        body: [
          '2.1. Uy egasi topshiradi, Escape esa haq evaziga uy egasining nomidan va hisobidan quyidagi harakatlarni bajaradi:',
          '• e’lonni platformada joylash va mehmonlarga ko‘rsatish;',
          '• mehmonlar bilan e’lon shartlari asosida turar joy shartnomalarini rasmiylashtirish (bronlash);',
          '• mehmonlardan to‘lov tashkiloti orqali bron summasini qabul qilish;',
          '• bekor qilish qoidasiga muvofiq mehmonlarga pulni qaytarish;',
          '• qabul qilingan mablag‘ni agent haqini ushlab qolgan holda uy egasiga o‘tkazish.',
          '2.2. Turar joy shartnomasi bo‘yicha xizmatni (dachani berish, uning holati va xavfsizligi) uy egasi o‘zi ko‘rsatadi va bu xizmat uchun mehmon oldida javobgar.',
          '2.3. Mehmonning Escape’ga to‘lagan summasi uy egasiga to‘langan hisoblanadi. Uy egasi mehmondan shu bron uchun qo‘shimcha to‘lov talab qilmaydi (e’londa ko‘rsatilgan depozit bundan mustasno).',
        ],
      },
      {
        title: '3. Uy egasining kafolatlari',
        body: [
          'Ofertani qabul qilib, uy egasi kafolat beradi:',
          '• dacha unga mulk huquqi asosida tegishli yoki uni ijaraga berishga qonuniy huquqi bor (ijarachi bo‘lsa — mulkdorning yozma roziligi bor; umumiy mulk bo‘lsa — boshqa mulkdorlarning roziligi bor);',
          '• dacha garovda, hibsda yoki nizoda bo‘lsa, bu uni ijaraga berishga to‘sqinlik qilmaydi;',
          '• dacha yong‘in, sanitariya, elektr, gaz va qurilish xavfsizligi talablariga javob beradi; basseyn, sauna, mangal va boshqa jihozlar soz va xavfsiz;',
          '• qonunchilikda talab qilinadigan hollarda ijara shartnomalari va daromad soliq organlarida ro‘yxatdan o‘tkaziladi, soliqlar o‘z vaqtida to‘lanadi;',
          '• e’londagi rasmlar shu dachaga tegishli va ulardan foydalanish huquqi uy egasida.',
          'Kafolat noto‘g‘ri bo‘lib chiqsa, uy egasi bundan kelib chiqqan barcha zarar va da’volar uchun javob beradi (8-bo‘lim).',
        ],
      },
      {
        title: '4. E’lon va kalendar',
        body: [
          '4.1. Uy egasi e’londa haqiqiy rasmlar, aniq manzil, sig‘im, xonalar soni, qulayliklar, narxlar, kelish/ketish vaqti va qoidalarni ko‘rsatadi. Aniq manzil mehmonga faqat to‘lovdan keyin ko‘rsatiladi.',
          '4.2. Escape har bir e’lonni joylashdan oldin tekshiradi va sababini ko‘rsatib rad etishi, tuzatishni so‘rashi yoki keyinchalik yashirishi mumkin (masalan, ma’lumot noto‘g‘ri bo‘lsa, shikoyatlar tushsa yoki qonun buzilsa). Qo‘shimcha hujjat (mulk huquqini tasdiqlovchi hujjat, pasport) so‘ralishi mumkin.',
          '4.3. Uy egasi kalendarni o‘z vaqtida yangilaydi: boshqa yo‘l bilan band qilingan sanalarni yopadi. Platforma orqali bron qilingan sanani boshqa shaxsga berish taqiqlanadi.',
          '4.4. Narx va qoidalarning o‘zgarishi faqat keyingi bronlarga taalluqli; allaqachon to‘langan bronlar bron vaqtidagi shartlarda bajariladi.',
        ],
      },
      {
        title: '5. Bronlar va mehmonni qabul qilish',
        body: [
          '5.1. Bo‘sh sanaga to‘langan bron uy egasining alohida tasdig‘isiz tuzilgan hisoblanadi. Bron haqida xabar kabinetda va SMS orqali yuboriladi.',
          '5.2. Uy egasi mehmonni bronda ko‘rsatilgan sanada, e’londagi holatda qabul qiladi, bron davomida telefon orqali aloqada bo‘ladi va mehmon kelganini kabinetda belgilaydi.',
          '5.2-1. Mehmon kelganini tasdiqlash uchun uy egasi mehmondan 4 xonali kelish kodini oladi va kabinetga kiritadi. Kodni faqat mehmon ko‘radi va uni uyga kirib, dacha e’londagidek ekanini ko‘rgach aytadi. Kodni talab qilish, uni mehmon kelmasdan olishga urinish yoki kodni berishni qo‘shimcha to‘lovga bog‘lash taqiqlanadi. Kod 5 marta noto‘g‘ri kiritilsa, bron Escape operatori tekshiruviga o‘tadi.',
          '5.2-2. Mehmon “Muammo bor” orqali murojaat qilsa, shu bron bo‘yicha uy egasining ulushi Escape qaror qabul qilguncha (odatda 3 ish kuni) muzlatiladi. Escape ikkala tomonning tushuntirishini oladi va ulushni uy egasiga o‘tkazish yoki mehmonga pulni to‘liq qaytarish haqida qaror qabul qiladi; qaytarilganda uy egasiga hech narsa o‘tkazilmaydi.',
          '5.3. Uy egasi chet el fuqarolarini qonunchilikda belgilangan tartibda vaqtincha ro‘yxatga qo‘yadi.',
          '5.4. Uy egasi mehmonning ma’lumotlaridan faqat shu bronni bajarish uchun foydalanadi, ularni uchinchi shaxslarga bermaydi va reklama uchun ishlatmaydi.',
        ],
      },
      {
        title: '6. Agent haqi va hisob-kitoblar',
        body: [
          `6.1. Agent haqi har bir bron summasining ${commission} ni tashkil etadi. Bron bekor qilinganda agent haqi mehmonga qaytarilmagan summadan hisoblanadi. To‘lov tashkilotining komissiyasi agent haqi hisobidan qoplanadi.`,
          `6.1-1. “Asoschi uy egasi” aksiyasi. Escape’da birinchi bo‘lib e’loni faollashtirilgan ${FOUNDER_HOSTS} ta uy egasi uchun agent haqi birinchi e’loni faollashtirilgan kundan boshlab ${FOUNDER_MONTHS} oy davomida ${pct(FOUNDER_COMMISSION)} ni tashkil etadi. Stavka bron rasmiylashtirilgan paytda belgilanadi va shu bron uchun o‘zgarmaydi; muddat tugagach yangi bronlarga ${commission} qo‘llanadi. Aksiya muddati va stavkasi uy egasi kabinetida ko‘rsatiladi.`,
          '6.2. Agent haqi Escape tomonidan qabul qilingan mablag‘dan ushlab qolinadi. Uy egasi alohida to‘lov qilmaydi.',
          '6.2-1. Mehmon bron summasining bir qismini Escape keshbeki bilan to‘lasa, bu qism Escape hisobidan qoplanadi: uy egasining ulushi bronning to‘liq narxidan hisoblanadi va kamaymaydi.',
          `6.3. Mehmon to‘lagan summa to‘lov tashkilotida saqlanadi. Uy egasi mehmonning kelish kodi bilan uning kelganini tasdiqlaganda yoki ketish kuni avtomatik ravishda uy egasining ulushi (${hostShare}, 6.1-1-band bo‘yicha bronlarda ${pct(1 - FOUNDER_COMMISSION)}) u ko‘rsatgan bank kartasi yoki hisob raqamiga o‘tkaziladi. Pul to‘lov tashkiloti va bank reglamentiga ko‘ra, odatda 1–3 bank ish kunida tushadi.`,
          '6.3-1. “Omad barabani” aksiyasi. Mehmon aksiyada jismoniy sovg‘a (masalan, ichimlik, go‘sht, mangal to‘plami) yutsa, sovg‘a kabinetda shu bron yonida ko‘rsatiladi. Uy egasi sovg‘ani o‘z hisobidan xarid qilib, mehmon kelganida unga topshiradi. Escape sovg‘aning aksiya qoidalarida ko‘rsatilgan qiymatini uy egasiga qoplaydi: u mehmon kelganini tasdiqlaganda uy egasining ulushiga qo‘shib o‘tkaziladi va Escape’ning agent haqidan ayriladi. Bron bekor qilinsa, sovg‘a ham bekor bo‘ladi va qoplanmaydi.',
          '6.3-2. Uy egasi yutilgan sovg‘ani topshirmasa, mehmon shikoyati asosida Escape sovg‘a qiymatini mehmonga bonus sifatida beradi va uni uy egasining keyingi to‘lovlaridan ushlab qolishga haqli.',
          '6.4. Uy egasi to‘lov rekvizitlarining to‘g‘riligi uchun javob beradi. Noto‘g‘ri rekvizit sababli kechikkan yoki boshqa shaxsga o‘tgan to‘lov uchun Escape javob bermaydi.',
          '6.5. Escape kabinetda har bir bron va o‘tkazma bo‘yicha ma’lumotni, har oy yakunida esa agent hisobotini (qabul qilingan, qaytarilgan, o‘tkazilgan summalar va agent haqi) joylaydi. Uy egasi 5 ish kuni ichida yozma e’tiroz bildirmasa, hisobot qabul qilingan va xizmatlar to‘liq ko‘rsatilgan hisoblanadi.',
          '6.6. Escape uy egasi uchun soliq agenti emas, agar qonunchilikda boshqacha belgilanmagan bo‘lsa. O‘z daromadidan soliqlarni uy egasi mustaqil to‘laydi.',
        ],
      },
      {
        title: '7. Bekor qilish',
        body: [
          `7.1. Mehmon bekor qilganda pul bekor qilish qoidasiga muvofiq qaytariladi. Qaytarilmagan summa bron kabi bo‘linadi: ${hostShare} — uy egasiga, ${commission} — Escape’ga.`,
          '7.2. Uy egasi bronni bekor qilsa yoki mehmonni qabul qilmasa, mehmonga to‘langan summa to‘liq (100%) qaytariladi va uy egasiga hech narsa o‘tkazilmaydi.',
          '7.3. Bunday holatda Escape mehmonni boshqa dachaga joylashtirish uchun qilgan hujjat bilan tasdiqlangan qo‘shimcha xarajatlarni (bron summasining 20 foizidan oshmagan miqdorda) uy egasining keyingi to‘lovlaridan ushlab qolishga haqli.',
          '7.4. Uzrli sabablar (fors-major, dachada uy egasi aybisiz yuz bergan avariya) hujjat bilan tasdiqlansa, 7.3-band qo‘llanilmaydi.',
          '7.5. Asossiz yoki takroriy bekor qilishlar e’lonni vaqtincha to‘xtatish yoki o‘chirishga asos bo‘ladi.',
        ],
      },
      {
        title: '8. Javobgarlik',
        body: [
          '8.1. Uy egasi dachaning holati, xavfsizligi, e’londagi ma’lumotlarning to‘g‘riligi va mehmonlarga ko‘rsatilgan xizmat uchun to‘liq javob beradi, jumladan, dachaning nosozligi yoki xavfli holati sababli mehmonlarning hayoti, sog‘lig‘i va mol-mulkiga yetkazilgan zarar uchun.',
          '8.2. Uy egasining kafolatlari yoki majburiyatlari buzilishi sababli uchinchi shaxslar (mehmonlar, mulkdorlar, davlat organlari) Escape’ga da’vo qilsa, uy egasi Escape’ga bundan ko‘rgan zararni, jumladan sud xarajatlarini qoplaydi.',
          '8.3. Mehmon yetkazgan zarar bo‘yicha talablarni uy egasi mehmonga qo‘yadi. Escape sug‘urtachi emas va bunday zararni qoplamaydi, biroq ketish kunidan 48 soat ichida xabar berilsa, mehmonning ma’lumotlarini va bron tafsilotlarini taqdim etib yordam beradi.',
          '8.4. Qonunchilikda boshqacha belgilanmagan bo‘lsa, Escape’ning uy egasi oldidagi javobgarligi nizoli bron bo‘yicha olingan agent haqi bilan cheklanadi; Escape boy berilgan foyda uchun javob bermaydi. Bu cheklov qasddan yetkazilgan zararga taalluqli emas.',
          '8.5. Escape mehmonlarning xatti-harakatlari va to‘lov tashkilotlari, banklar, aloqa operatorlari faoliyatidagi uzilishlar uchun, agar ularda Escape’ning aybi bo‘lmasa, javob bermaydi.',
        ],
      },
      {
        title: '9. Platformani chetlab o‘tish taqiqi',
        body: [
          '9.1. Platforma orqali topilgan mehmondan shu bron yoki keyingi 12 oy ichidagi bronlar uchun to‘lovni platformadan tashqarida olish, mehmonni bronni bekor qilib to‘g‘ridan-to‘g‘ri to‘lashga undash taqiqlanadi.',
          '9.2. Bu taqiq buzilsa, Escape uy egasining e’lonlarini to‘xtatishi va har bir shunday holat uchun platformadan tashqarida olingan summa bo‘yicha agent haqi miqdoridagi jarimani keyingi to‘lovlardan ushlab qolishi mumkin.',
        ],
      },
      {
        title: '10. Kontent va sharhlar',
        body: [
          '10.1. Uy egasi Escape’ga e’londagi rasm va matnlardan platformada, mobil ilovada, qidiruv tizimlarida va Escape reklamasida dacha va platformani tanitish uchun foydalanishga oddiy (eksklyuziv bo‘lmagan), bepul, shartnoma muddati va u tugaganidan keyin 6 oy davomida amal qiladigan litsenziya beradi.',
          '10.2. Escape rasmlarni sifatini yaxshilash yoki shaxsiy ma’lumotlarni (avtomobil raqami, odamlar yuzi) yashirish uchun tahrirlashi mumkin.',
          '10.3. Sharhlarni faqat shu dachada dam olgan mehmonlar qoldiradi. Escape sharhlarni uy egasining xohishiga ko‘ra o‘chirmaydi, lekin haqorat, yolg‘on yoki shaxsiy ma’lumot bo‘lgan sharhlarni olib tashlaydi.',
        ],
      },
      {
        title: '11. Maxfiylik',
        body: [
          'Tomonlar shartnomani bajarish jarayonida bir-biridan olgan tijorat va shaxsiy ma’lumotlarni maxfiy saqlaydi. Uy egasining shaxsga doir ma’lumotlari Maxfiylik siyosatiga muvofiq qayta ishlanadi.',
        ],
      },
      {
        title: '12. Fors-major',
        body: [
          'Tomonlar yengib bo‘lmaydigan kuch holatlari (tabiiy ofat, sel, yer qimirlashi, yong‘in, epidemiya, davlat organlarining cheklov qarorlari) tufayli majburiyatlarni bajarmaganlik uchun javob bermaydi. Bunday holatda bronlar bekor qilinadi va mehmonlarga pul to‘liq qaytariladi. Tomon bunday holat yuz berganidan 3 kun ichida ikkinchi tomonga xabar beradi.',
        ],
      },
      {
        title: '13. Muddat, o‘zgartirish va bekor qilish',
        body: [
          '13.1. Shartnoma muddatsiz tuziladi.',
          '13.2. Uy egasi e’lonlarini o‘chirib, istalgan vaqtda shartnomani bekor qilishi mumkin. Allaqachon to‘langan bronlar bajarilishi va ular bo‘yicha hisob-kitoblar yakunlanishi shart.',
          '13.3. Escape shartnomani 10 kun oldin xabar berib, uy egasi shartlarni jiddiy buzganda (qalbaki e’lon, firibgarlik, mehmonlar xavfsizligiga tahdid, 9-bo‘limni buzish) esa darhol bekor qilishi mumkin.',
          '13.4. Escape ofertani o‘zgartirishi mumkin. Yangi tahrir kuchga kirishidan kamida 10 kun oldin kabinetda va SMS orqali xabar beriladi. Uy egasi yangi tahrirga rozi bo‘lmasa, 13.2-bandga muvofiq shartnomani bekor qilishi mumkin; e’lonlarni joylashda davom etish yangi tahrirni qabul qilish hisoblanadi.',
        ],
      },
      {
        title: '14. Nizolarni hal qilish',
        body: [
          '14.1. Nizolar avval muzokara yo‘li bilan hal qilinadi. Yozma e’tirozga (pretenziyaga) 10 ish kuni ichida javob beriladi.',
          '14.2. Kelishuvga erishilmasa, nizo O‘zbekiston Respublikasi qonunchiligiga muvofiq Escape joylashgan joydagi sudda (yakka tartibdagi tadbirkor va yuridik shaxslar bilan — iqtisodiy sudda) ko‘rib chiqiladi.',
          '14.3. Shartnomaga O‘zbekiston Respublikasi qonunchiligi qo‘llaniladi. Shartnomaning biror bandi haqiqiy emas deb topilsa, qolgan bandlar o‘z kuchini saqlaydi. O‘zbek tilidagi matn ustun turadi.',
        ],
      },
      requisitesFull,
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
  wheel: {
    id: 'wheel',
    title: 'Aksiya qoidalari: “Omad barabani”',
    version: TERMS_VERSION,
    intro:
      `“Omad barabani” — ${COMPANY.name} (“Escape”) tomonidan o‘tkaziladigan rag‘batlantiruvchi aksiya. Ishtirok bepul: alohida to‘lov olinmaydi, bron narxi aksiya sababli oshirilmaydi. Sovg‘alar fondi Escape’ning agent haqi hisobidan shakllanadi.`,
    sections: [
      {
        title: '1. Kim ishtirok etadi',
        body: [
          '1.1. Platformada ro‘yxatdan o‘tgan va bron uchun to‘lovi tasdiqlangan mehmon.',
          '1.2. Har bir to‘langan bron uchun barabanni bir marta aylantirish mumkin. Aylantirish dam olish boshlanguncha (mehmon kelganini uy egasi tasdiqlaguncha) “Bronlarim” bo‘limida mavjud.',
          '1.3. To‘lanmagan, muddati o‘tgan yoki bekor qilingan bron uchun baraban aylantirilmaydi.',
        ],
      },
      {
        title: '2. Sovg‘alar va yutish ehtimoli',
        body: [
          ...prizeOdds().map(({ prize, pct: p }) => `• ${prize.title} — ${String(p).replace('.', ',')}%`),
          '2.1. Natija tugma bosilgan zahoti Escape serverida tasodifiy tarzda aniqlanadi; baraban animatsiyasi faqat natijani ko‘rsatadi. Natijani qayta aylantirib o‘zgartirib bo‘lmaydi.',
          `2.2. Jismoniy sovg‘alar ${sum(ITEM_MIN_SUBTOTAL)} va undan qimmat bronlar uchun beriladi. Oylik sovg‘alar soni cheklangan: ${PRIZES.filter((p) => p.monthlyLimit).map((p) => `${p.short.toLowerCase()} — ${p.monthlyLimit} ta`).join(', ')}.`,
          '2.3. Oylik sovg‘alar fondi tugasa yoki sovg‘a 2.2-bandga mos kelmasa, tushgan sovg‘a o‘rniga “Bu safar omad kelmadi” natijasi beriladi. Bunda boshqa sovg‘alarning ehtimoli oshmaydi.',
        ],
      },
      {
        title: '3. Sovg‘ani olish',
        body: [
          '3.1. Jismoniy sovg‘ani uy egasi mehmon dachaga kelganida topshiradi. Yutilgan sovg‘a mehmonning va uy egasining kabinetida shu bron yonida ko‘rinadi.',
          '3.2. Bonus pul (masalan, 50 000 so‘m) Escape keshbeki kabi hisoblanadi: dam olish yakunlangach hamyonga tushadi va keyingi bronlarda keshbek qoidalariga ko‘ra ishlatiladi. Naqd pulga almashtirilmaydi.',
          '3.3. Sovg‘a boshqa shaxsga o‘tkazilmaydi va pulga almashtirilmaydi. Sovg‘a turi (masalan, ichimlik brendi) mavjudligiga qarab teng qiymatlisiga almashtirilishi mumkin.',
          '3.4. Uy egasi sovg‘ani bermasa, dam olish tugaganidan keyin 3 kun ichida qo‘llab-quvvatlash xizmatiga yozing: sovg‘a qiymati hamyoningizga bonus sifatida yoziladi.',
        ],
      },
      {
        title: '4. Bekor qilish va cheklovlar',
        body: [
          '4.1. Bron bekor qilinsa (kim tomonidan bo‘lishidan qat’i nazar), unga tushgan sovg‘a ham bekor bo‘ladi.',
          '4.2. Aksiyadan firibgarlik maqsadida foydalanish (soxta bronlar, bir necha akkaunt) aniqlansa, sovg‘alar bekor qilinadi va akkaunt bloklanishi mumkin.',
          '4.3. Spirtli ichimlik va tamaki mahsulotlari sovg‘a sifatida berilmaydi.',
          '4.4. Escape aksiya shartlarini, sovg‘alar ro‘yxatini va ehtimollarni ushbu sahifada e’lon qilib o‘zgartirishi yoki aksiyani to‘xtatishi mumkin. O‘zgarishdan oldin yutilgan sovg‘alar beriladi.',
        ],
      },
      requisites,
    ],
  },
};

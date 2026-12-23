# Escape — dacha bron qilish va bonus ilovasi (Angular)

Chimyon, Chorvoq, Bo‘stonliq, Parkent va Zomindagi dachalarni onlayn bron qilish sayti: telefon raqam orqali kirish,
hudud va sana bo‘yicha qidirish, qulayliklar bo‘yicha filtrlash, bron qilish va ball yig‘ish.
Interfeys tili — o‘zbek (lotin), valyuta — so‘m.

**Ikki layout, bitta dizayn uslubi** (ranglar, pill tugmalar, radiuslar, Onest shrifti — `src/styles.scss` dagi tokenlar):

- **Telefon (< 960px):** mobil ilova ko‘rinishi — 460px ustun, pastki suzuvchi menyu, bottom sheetlar.
- **Desktop (≥ 960px):** veb-sayt ko‘rinishi — yuqori header-navigatsiya, segmentli qidiruv paneli, kartalar gridi,
  natijalarda chap filtr paneli, dacha sahifasida galereya va yopishqoq bron kartasi, sheetlar o‘rniga markazdagi modal oynalar.

## Ishga tushirish

```bash
npm install
npm start          # http://localhost:4200
npm run build
```

Node.js 20.19+ / 22.12+ kerak (Angular 21).

**Demo kirish:** istalgan raqam, SMS kod — `1234`.

Ilova ikki rejimda ishlaydi:

| Rejim | Qanday yoqiladi | Ma’lumot qayerda |
| --- | --- | --- |
| Demo | `npm start`, `npm run build` (sukut) | Brauzerning localStorage’ida — har bir qurilmada alohida |
| Server | `npx ng serve -c api`, `npx ng build -c production,api` | `server/` dagi API va PostgreSQL — hamma uchun umumiy |

Server manzili `src/environments/environment.api.ts` da (`apiUrl`). Server rejimida avval serverni ishga tushiring (pastda).

## Server (`server/`)

Node.js + Fastify + PostgreSQL (Drizzle ORM). Narx, band sanalar va ballarni server hisoblaydi — brauzerdan kelgan
summaga ishonilmaydi. Narx qoidalari ilova bilan bitta fayldan olinadi (`src/app/core/pricing.ts`, `loyalty.ts`).

```bash
cd server
npm install
npm run dev        # http://localhost:3000, baza: ichki PGlite (./.data), o‘rnatish shart emas
npm test           # API testlari (auth, bron, bir vaqtdagi bronlar, ballar, uy egasi, admin, rasm yuklash)
```

PostgreSQL bilan (Docker, repo ildizidan):

```bash
docker compose -f server/docker-compose.yml up --build    # API :3000 + PostgreSQL 17
```

Sozlamalar — `server/.env.example`. Productionda albatta: `NODE_ENV=production`, uzun `JWT_SECRET`,
`DEMO_MODE=false`, haqiqiy `DATABASE_URL`, `CORS_ORIGINS` (sayt manzili), `PUBLIC_URL`, `ADMIN_PHONES`.

| Endpoint | Vazifasi |
| --- | --- |
| `POST /api/auth/code`, `POST /api/auth/verify` | SMS kod (5 daqiqa, 5 urinish, qayta yuborish 1 daqiqadan keyin) → JWT (30 kun) |
| `GET/PATCH /api/me` | Profil, ism |
| `GET /api/dachas`, `/api/dachas/:id`, `/api/dachas/busy` | Faol dachalar va band sanalar (ochiq) |
| `GET/POST /api/bookings` | Mehmon bronlari; bron tranzaksiya ichida, dacha qatori qulflanadi — ikki kishi bir kechani ololmaydi |
| `GET /api/loyalty`, `GET/PUT /api/favorites` | Ballar (yozuvlar jurnalidan hisoblanadi), sevimlilar |
| `POST /api/uploads` | Rasm yuklash (JPG/PNG/WEBP, 5 MB gacha) |
| `/api/host/listings…`, `/api/host/bookings…` | Uy egasi: e’lonlar, kalendar, bronlar, “Mehmon keldi” |
| `GET /api/admin/stats`, `GET /api/admin/bookings` | Ko‘rsatkichlar va oxirgi 200 ta bron (`ADMIN_PHONES` dagi raqamlar) |
| `GET /api/admin/listings?status=`, `POST …/:id/approve`, `POST …/:id/reject` | Moderatsiya: tasdiqlash, sabab bilan rad etish yoki yashirish |

Demo rejimda (`DEMO_MODE=true`) kod har doim `1234`, uy egasi e’lonini o‘zi tasdiqlay oladi, mehmon “yetib keldim”
deya oladi. Productionda bular o‘chadi: e’lonni admin tasdiqlaydi, kelishni uy egasi tasdiqlaydi.
Uy egasi tasdiqlamasa, ketish kuni kelganda bron avtomatik yakunlanadi va ballar beriladi.

**VPS’ga joylash (asosiy yo‘l).** `deploy/` — bitta serverda Caddy (HTTPS) + server + PostgreSQL + kunlik
zaxira, `docker compose up -d --build` bilan. Batafsil: [deploy/README.md](deploy/README.md). Shaxsga doir
ma’lumotlar O‘zbekistonda saqlanishi kerakligi uchun VPS O‘zbekistondagi data markazda bo‘lishi kerak.
Sayt `ng build -c production,vps` bilan API’ni shu domendagi `/api` dan oladi.

**Vercel’ga joylash (muqobil, ma’lumotlar xorijda saqlanadi).** `server/` alohida Vercel loyihasi sifatida joylanadi (Root Directory: `server`).
`server/vercel.json` → `scripts/build-vercel.mjs` serverni bitta Vercel Function’ga yig‘adi (migratsiyalar ichida).
Kerakli sozlamalar: `DATABASE_URL` (masalan Neon Postgres, Vercel → Storage), `JWT_SECRET`, `DEMO_MODE`,
`CORS_ORIGINS` (sayt manzili), `BLOB_READ_WRITE_TOKEN` (Vercel Blob — rasmlar uchun).
Demo rejimda (`DEMO_MODE=true`) hech kimga admin roli berilmaydi: kod `1234` bo‘lgani uchun admin raqami bilan
istalgan odam kira olardi. Admin panel serverda haqiqiy SMS ulangach ishlaydi.

**To‘lov va split.** Bron ikki bosqichda bo‘ladi:

1. `POST /api/bookings` narxni serverda hisoblaydi, sanalarni `PAYMENT_HOLD_MINUTES` (15) daqiqaga band qiladi
   (`awaiting_payment`) va to‘lov tizimida checkout ochadi; sayt mehmonni `checkoutUrl` ga yuboradi.
2. To‘lov tizimi `POST /api/payments/webhook/:provider` ga imzolangan xabar yuboradi. Faqat shu xabar bronni
   tasdiqlaydi (`pending`), ballarni “kutilmoqda”ga yozadi va pulni bo‘lishni (`payment_splits`) qayd qiladi:
   uy egasiga 90%, Escape’ga 10%. Takroriy xabar hech narsani o‘zgartirmaydi. Vaqti o‘tib to‘langan bron,
   sanalar boshqaga o‘tgan bo‘lsa, avtomatik qaytariladi (refund).
3. Kechiktirilgan split: uy egasining ulushi mehmon kelganda (`arrived` yoki ketish kuni avtomatik)
   `PaymentProvider.releaseSplit` orqali o‘tkaziladi. Xato bo‘lsa, ulush “held” qoladi va keyingi so‘rovda
   qayta urinadi. Admin panel kutilayotgan va o‘tkazilgan summalarni ko‘rsatadi.

Hozir faqat `FakePayments` bor: serverning o‘zidagi test to‘lov sahifasi (`/api/payments/fake/:id`), pul
yechmaydi. WLCM (Octagram) shartnomasi va API hujjati kelganda `PaymentProvider` ning yangi adapteri
yoziladi (`createCheckout`, `parseWebhook`, `releaseSplit`, `refund`) — qolgan kod o‘zgarmaydi.

**Bekor qilish** (`src/app/core/cancellation.ts`, sayt va server uchun umumiy):
mehmon kelishdan 7+ kun oldin bekor qilsa — 100%, 3–6 kun — 50%, undan kam — 0% qaytariladi; kelish kunidan
boshlab bekor qilib bo‘lmaydi. Uy egasi bekor qilsa (sabab majburiy) — mehmonga 100%. Qaytarilmagan qism
odatdagidek 90/10 bo‘linadi va uy egasiga darhol o‘tkaziladi. Qaytarish `refunding` holatida saqlanadi va
xato bo‘lsa qayta yuboriladi. API: `POST /api/bookings/:id/cancel`, `POST /api/host/bookings/:id/cancel`.

**Huquqiy hujjatlar** (`src/app/core/legal-docs.ts`, sahifa `/legal/:id`): foydalanish shartlari, maxfiylik
siyosati, uy egalari uchun agentlik ofertasi, bekor qilish qoidasi. Bular **loyiha matnlari**: yurist
tekshirib, `COMPANY` rekvizitlarini to‘ldirgach `LEGAL_DRAFT = false` qilinadi. Rozilik qayd qilinadi:
mehmon kirishda (`users.terms_accepted_at`, `terms_version`), uy egasi birinchi e’londa
(`host_terms_accepted_at`, `host_terms_version`). Matn jiddiy o‘zgarsa, `legal.ts` dagi versiyani oshiring.

**Hali ulanmagan (shartnoma va kalitlar kerak):**

- To‘lov — WLCM / Paylov adapteri (yuqoriga qarang).
- SMS — `SMS_PROVIDER=console` kodni logga yozadi. `eskiz` adapteri Eskiz.uz hujjatlari asosida yozilgan,
  jonli akkauntda sinalmagan.
- Rasmlar — `server/uploads` papkasiga yoziladi. Bir nechta server yoki serverless hostingda S3-mos saqlash kerak
  (`server/src/lib/storage.ts`).

## Ekranlar

| Yo‘l | Ekran |
| --- | --- |
| `/` | Boshlash (welcome) |
| `/login` | Telefon raqam → SMS kod → ism (yangi foydalanuvchi uchun) |
| `/home` | Qidiruv, saralash, bonus kartasi, hududlar, mashhur dachalar (tanlangan sanada bo‘shlari birinchi) |
| `/results` | Bo‘sh dachalar + “Bu sanalarda band” bo‘limi; filtrlar: hudud, sanalar, mehmonlar, narx, turi, qulayliklar |
| `/dacha/:id` | Dacha: rasmlar, xonalar/karavotlar, qulayliklar, narxlar, qoidalar, uy egasi, reyting, bron qilish |
| `/bookings` | Bronlarim |
| `/bonuses` | Ball balansi, daraja, “Qanday ishlaydi”, ballar tarixi |
| `/favorites`, `/profile` | Sevimlilar, profil (ism, ko‘rinish: tizim/yorug‘/qorong‘i, chiqish) |
| `/host` | Uy egasi kabineti: daromad, dachalarim (holati, amallar), kelgan bronlar, “Mehmon keldi” |
| `/host/new`, `/host/:id/edit` | Dacha qo‘shish / tahrirlash: joylashuv, sig‘im, narxlar, qulayliklar, qoidalar, rasmlar (3–8), tavsif |
| `/host/:id/calendar` | Oylik kalendar: bron qilingan kunlar, qo‘lda yopish/ochish, har kun narxi |
| `/admin` | Boshqaruv paneli: ko‘rsatkichlar, e’lonlarni tasdiqlash / rad etish / yashirish, barcha bronlar |

## Uy egasi kabineti (`src/app/core/state/host.store.ts`)

- Istalgan foydalanuvchi profil yoki yuqori menyudagi “Uy egasi” orqali dacha joylay oladi.
- Yangi e’lon “Tekshiruvda” holatida bo‘ladi va qidiruvda ko‘rinmaydi; admin tasdiqlagach “Faol” bo‘ladi
  (demo rejimda “Demo: tasdiqlash” tugmasi ham bor).
- Admin e’lonni sabab bilan rad etsa (yoki faol e’lonni yashirsa), uy egasi sababni kabinetida ko‘radi.
  Tahrirlab saqlasa, e’lon qayta tekshiruvga tushadi. Faol e’lonni to‘xtatish va qayta yoqish mumkin.
- Kalendarda yopilgan kunlar mehmonlar uchun band hisoblanadi.
- Xizmat haqi — brondan 10% (`COMMISSION`); uy egasiga mehmon to‘lagan summaning 90% i tushadi.
  Ball bilan berilgan chegirma platforma hisobidan.
- “Mehmon keldi” tasdig‘i mehmonning kutilayotgan ballarini balansga o‘tkazadi.
- Rasmlar brauzerda kichraytiriladi (JPEG, 1280px). Server rejimida serverga yuklanadi, demo rejimida localStorage’da.

## Boshqaruv paneli (`src/app/features/admin/admin.ts`)

- Kim kiradi: server rejimida faqat `ADMIN_PHONES` dagi raqamlar (shu raqam bilan qayta kirganda admin bo‘ladi);
  demo rejimda hamma.
- Ko‘rsatkichlar: tekshiruvni kutayotgan va faol e’lonlar, bronlar, foydalanuvchilar, aylanma va xizmat haqi (10%).
- Bo‘limlar: Tekshiruvda (to‘liq ma’lumot, rasmlar, uy egasi raqami — tasdiqlash, “Tekshirilgan” belgisi, rad etish),
  Faol (yashirish), Rad etilgan (qayta faollashtirish), To‘xtatilgan (uy egasi o‘zi to‘xtatgan), Bronlar.
- Rad etish sababi tayyor variantlardan tanlanadi yoki yoziladi (5–300 belgi) va uy egasiga ko‘rsatiladi.

## Dacha qoidalari (`src/app/core/state/dacha.store.ts`)

- Dacha butunligicha ijaraga beriladi: bitta dacha = bitta bron. Band sanalarga ikkinchi bron qilib bo‘lmaydi
  (qidiruvda, dacha sahifasida va to‘lovdan oldin tekshiriladi).
- Narx: ish kunlari (yak–pay) va dam olish kechalari (juma, shanba) uchun alohida.
- Har bir dachada eng kam muddat (`minNights`), sig‘imi (`maxGuests`) va joyida beriladigan qaytariladigan depozit bor.
- Qidiruv sukut bo‘yicha eng yaqin juma–yakshanbaga qo‘yiladi.

## Bonus qoidalari (`src/app/core/loyalty.ts`)

- 20 000 so‘m to‘lov = 1 ball.
- Hozircha ballar faqat yig‘iladi (`REDEMPTION_ENABLED = false`): split’da uy egasining 90% ulushi mehmon
  to‘lagan puldan chiqishi kerak. Ball bilan to‘lash keyin yoqilsa, chegirma Escape ulushidan oshmasligi kerak.
- Ball mehmon dachaga yetib kelguncha “kutilmoqda” holatida turadi, keyin balansga o‘tadi.
- Darajalar jami hisoblangan ball bo‘yicha: Kumush 0+, Oltin 1000+, Platina 3000+.

## Ma’lumotlar qatlami

UI faqat `src/app/core/data/repositories.ts` dagi abstrakt klasslarga bog‘langan:

- `AuthRepository` — SMS kod yuborish/tekshirish
- `DachaRepository` — dachalar ro‘yxati va band sanalar (uy egalari kalendari)
- `HostRepository` — uy egasining e’lonlari, rasm yuklash, kalendar yopilgan kunlari, bronlari, kelganini tasdiqlash
- `BookingRepository` — bronlar: narx, to‘lov va ballarni ma’lumot manbai hisoblaydi
- `LoyaltyRepository`, `FavoritesRepository`

`app.config.ts` ularni `apiUrl` bo‘lsa `http-adapters.ts` ga (server), bo‘lmasa `local-adapters.ts` ga (demo) ulaydi.
Demo rejimda kelish sanasi kelganda (yoki “Demo: yetib keldim” bosilganda) ball balansga o‘tadi.
Ba’zi dachalar namunaviy ravishda yaqin dam olish kunlariga band qilib qo‘yilgan.

Rasmlar hozircha Unsplash’dan olingan namunalar (`mock-data.ts` → `PHOTOS`); dachalarning haqiqiy rasmlari bilan almashtiring.

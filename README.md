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

## Dacha qoidalari (`src/app/core/state/dacha.store.ts`)

- Dacha butunligicha ijaraga beriladi: bitta dacha = bitta bron. Band sanalarga ikkinchi bron qilib bo‘lmaydi
  (qidiruvda, dacha sahifasida va to‘lovdan oldin tekshiriladi).
- Narx: ish kunlari (yak–pay) va dam olish kechalari (juma, shanba) uchun alohida.
- Har bir dachada eng kam muddat (`minNights`), sig‘imi (`maxGuests`) va joyida beriladigan qaytariladigan depozit bor.
- Qidiruv sukut bo‘yicha eng yaqin juma–yakshanbaga qo‘yiladi.

## Bonus qoidalari (`src/app/core/loyalty.ts`)

- 20 000 so‘m to‘lov = 1 ball; 1 ball = 1 000 so‘m chegirma.
- Ball bilan bron summasining ko‘pi bilan 30% i to‘lanadi.
- Ball mehmon dachaga yetib kelguncha “kutilmoqda” holatida turadi, keyin balansga o‘tadi.
- Darajalar jami hisoblangan ball bo‘yicha: Kumush 0+, Oltin 1000+, Platina 3000+.

## Ma’lumotlar qatlami

UI faqat `src/app/core/data/repositories.ts` dagi abstrakt klasslarga bog‘langan:

- `AuthRepository` — SMS kod yuborish/tekshirish
- `DachaRepository` — dachalar ro‘yxati va band sanalar (uy egalari kalendari)
- `BookingRepository` — bronlar
- `StayStatusSource` — mehmon yetib kelganini bildiradi (uy egasi tasdig‘i)
- `LoyaltyRepository`, `FavoritesRepository`
- `PaymentGateway` — Payme, Click, Uzum, Uzcard/Humo

Prototipda ular `local-adapters.ts` dagi localStorage adapterlariga ulangan (`app.config.ts` → `LOCAL_DATA_PROVIDERS`).
Haqiqiy API ga o‘tish uchun HTTP adapterlar yozib, shu provider ro‘yxatini almashtirish kifoya.
Prototipda kelish sanasi kelganda (yoki “Demo: yetib keldim” bosilganda) ball balansga o‘tadi.
Ba’zi dachalar namunaviy ravishda yaqin dam olish kunlariga band qilib qo‘yilgan.

Rasmlar hozircha Unsplash’dan olingan namunalar (`mock-data.ts` → `PHOTOS`); dachalarning haqiqiy rasmlari bilan almashtiring.

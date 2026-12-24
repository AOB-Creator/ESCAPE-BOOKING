# Escape'ni ishga tushirish rejasi (2027-yil yanvar–may)

> Holati: 2026-yil 24-dekabr. Reja [biznes-model.md](biznes-model.md) asosida tuzilgan: oyiga 4 mln so'm xarajat, asoschi bir o'zi ishlaydi, pilot aprelda.
>
> Har bir bosqich oxirida **tekshiruv nuqtasi** bor. Mezonlar bajarilmasa, keyingi bosqichga o'tilmaydi.

---

## 0. Umumiy ko'rinish

| Bosqich | Muddat | Natija | Pul |
|---|---|---|---|
| **A. Qarorlar** | 25-dekabr – 10-yanvar | Nom, domen, yuridik shakl, to'lov tashkiloti tanlangan | ~1,5 mln (domen, logotip) |
| **B. Yuridik va shartnomalar** | 11-yanvar – 15-fevral | MChJ, bank hisobi, to'lov va SMS shartnomalari, yurist xulosasi | ~6,5 mln + oylik 4 mln |
| **C. Texnika** | 1-fevral – 15-mart | Server O'zbekistonda, haqiqiy to'lov va SMS ishlaydi, sinov bronlari o'tgan | oylik 4 mln ichida |
| **D. Dachalarni jalb qilish** | 1-fevral – 31-mart | 20 ta tekshirilgan, faol e'lon | oylik 4 mln ichida |
| **E. Yopiq sinov** | 16–31-mart | Tanishlar orqali 5–10 ta haqiqiy bron | — |
| **F. Pilot** | 1-aprel – 31-may | Ochiq ishga tushirish, 30 ta bron | oylik 4 mln ichida |

---

## A. Qarorlar (25-dekabr – 10-yanvar)

| # | Vazifa | Kim | Tayyor bo'lish belgisi |
|---|---|---|---|
| A1 | **Brend nomi** va `.uz` domenini tanlash. Ikki tilda (o'zbek, rus) yaxshi o'qilishi, Markaziy Osiyoda ham ishlashi kerak | Asoschi | Domen sotib olingan |
| A2 | **Yuridik shakl:** MChJ yoki YaTT. Agent sxemasi va split to'lov uchun odatda MChJ talab qilinadi. Yuristdan so'rash (savol 1) | Asoschi + yurist | Qaror yozilgan |
| A3 | **To'lov tashkilotini tanlash.** 3 tasiga yozish (Payme Business, Click, Uzum yoki WLCM/Paylov kabi split xizmatlari) | Asoschi | Tariflar jadvali to'ldirilgan (pastda) |
| A4 | **Pilot hududi:** Chorvoq yoki Chimyon. Asoschi yaxshi biladigan va tez boradigan joy | Asoschi | Tanlangan |

**To'lov tashkilotiga beriladigan savollar:**
1. Kechiktirib o'tkazish (hold) bormi: pul bizning hisobda turib, keyin uy egasiga o'tkaziladimi?
2. Bo'lib o'tkazish (split) bormi: bitta to'lovdan 90% uy egasiga, 10% bizga?
3. Jismoniy shaxs (uy egasi) kartasiga to'g'ridan-to'g'ri o'tkazish mumkinmi?
4. Komissiya necha foiz? Oylik minimal to'lov yoki ulanish to'lovi bormi?
5. Qisman qaytarish (refund) qo'llab-quvvatlanadimi?
6. API hujjatlari va test (sandbox) muhiti bormi?
7. Ulanish uchun qanday hujjatlar kerak va qancha vaqt oladi?

| Tashkilot | Hold | Split | Kartaga o'tkazish | Komissiya | Qaytarish | Sandbox | Muddat |
|---|---|---|---|---|---|---|---|
| | | | | | | | |
| | | | | | | | |
| | | | | | | | |

**Tekshiruv nuqtasi A:** nom va domen bor; hold + split beradigan kamida bitta to'lov tashkiloti topilgan. Topilmasa, reja to'xtaydi: modelni "to'lov joyida" variantiga o'zgartirish kerak bo'ladi.

---

## B. Yuridik va shartnomalar (11-yanvar – 15-fevral)

| # | Vazifa | Tayyor bo'lish belgisi |
|---|---|---|
| B1 | MChJ ochish (my.gov.uz / Davlat xizmatlari markazi), STIR olish | Guvohnoma bor |
| B2 | Bank hisobi ochish | Rekvizitlar bor |
| B3 | Buxgalter bilan shartnoma (oyiga ~800 ming) | Shartnoma imzolangan |
| B4 | **Yurist:** 3 ta oferta (mehmon, uy egasi, maxfiylik) va quyidagi 6 ta savol | Yozma xulosa |
| B5 | To'lov tashkiloti bilan shartnoma | Test kalitlari berilgan |
| B6 | Eskiz (yoki boshqa SMS provayder): akkaunt, yuboruvchi nomi (alpha-name), SMS shablonlarini tasdiqlatish | Shablonlar tasdiqlangan |
| B7 | Shaxsga doir ma'lumotlar bazasi operatori sifatida ro'yxatdan o'tish (talab bo'lsa, yurist aytadi) | Ro'yxatdan o'tilgan yoki talab yo'q |

**Yuristga beriladigan savollar:**
1. Agent sxemasi (mehmon pulini qabul qilib, uy egasiga o'tkazish) uchun to'lov tashkiloti litsenziyasi kerakmi yoki to'lov tashkilotining split xizmati yetarlimi?
2. Uy egalari jismoniy shaxs bo'lsa, ularga to'lashda soliq bo'yicha Escape'ning majburiyati bormi?
3. Shaxsga doir ma'lumotlarni O'zbekistonda saqlash talabi (2026-yil martdagi o'zgarishlar) bizga qanday qo'llanadi?
4. "Omad barabani" aksiyasi uchun ruxsat yoki litsenziya kerakmi?
5. Ofertalardagi jarima, to'lovni muzlatish va kelish kodi bandlari qonuniymi?
6. Keshbek (hamyon) elektron pul hisoblanadimi?

**Tekshiruv nuqtasi B:** MChJ va bank hisobi bor; to'lov tashkilotidan test kalitlari olingan; yurist kamida 1 va 3-savollarga javob bergan.

---

## C. Texnika (1-fevral – 15-mart)

Ilova va server tayyor. Ishga tushirish uchun quyidagilar qoladi:

| # | Vazifa | Holat | Kim |
|---|---|---|---|
| C1 | **To'lov adapteri:** tanlangan tashkilot API'si bo'yicha `PaymentProvider` (`server/src/lib/payments.ts`) ni yozish: checkout, webhook, split, refund. Hozir faqat sinov uchun `FakePayments` bor | ❌ Kerak. Hujjatlar kelgach ~1–2 hafta | Dasturchi (men) |
| C2 | **SMS:** `EskizSms` yozilgan, lekin haqiqiy akkauntda sinalmagan | ⚠️ Sinash kerak | Dasturchi |
| C3 | **VPS O'zbekistondagi data markazda** (2 GB RAM, 2 vCPU, 40 GB). Ko'rsatma: `deploy/README.md` | ❌ Sotib olish | Asoschi |
| C4 | DNS: domen → VPS IP | ❌ | Asoschi |
| C5 | `.env` ni to'ldirish: `DEMO_MODE=false`, `SMS_PROVIDER=eskiz`, maxfiy kalitlar (`openssl rand -hex 32`), `ADMIN_PHONES` | ❌ Kalitlarni chatga yozmang | Asoschi |
| C6 | Kompaniya rekvizitlarini kiritish (`src/app/core/legal-docs.ts`, `COMPANY`) va yurist ma'qullagach `LEGAL_DRAFT = false` | ❌ B1, B4 dan keyin | Dasturchi |
| C7 | Brend nomini butun ilovada almashtirish (logotip, sarlavhalar, SEO, ofertalar) | ❌ A1 dan keyin | Dasturchi |
| C8 | Yandex xarita kalitini domen bilan cheklash (Referer) | ❌ | Asoschi |
| C9 | Zaxira nusxani boshqa serverga haftalik ko'chirish | ❌ | Asoschi |
| C10 | Google Search Console va Yandex Webmaster'ga sitemap yuborish | ❌ | Asoschi |

**Sinov ssenariylari (haqiqiy pul bilan, kichik summada):**

| # | Ssenariy | Kutilgan natija |
|---|---|---|
| 1 | Telefon bilan kirish | SMS kod keladi |
| 2 | Bron va to'lov | Pul yechiladi, bron "Kutilmoqda", uy egasiga SMS |
| 3 | To'lamasdan chiqib ketish | 15 daqiqada sanalar bo'shaydi |
| 4 | Mehmon 7 kun oldin bekor qiladi | 100% qaytadi |
| 5 | Uy egasi bekor qiladi | 100% qaytadi, uy egasiga hech narsa o'tmaydi |
| 6 | Kelish kodi bilan tasdiqlash | 90% uy egasi kartasiga, 10% Escape hisobiga |
| 7 | "Muammo bor" → admin "Mehmonga qaytarish" | 100% qaytadi |
| 8 | "Muammo bor" → admin "Uy egasiga o'tkazish" | 90% uy egasiga o'tadi |
| 9 | Ketish kuni avtomatik yakunlanish | Uy egasining ulushi o'tadi, keshbek hamyonga tushadi |
| 10 | Bir sanaga ikki kishi bir vaqtda bron qiladi | Faqat bittasi o'tadi |

**Tekshiruv nuqtasi C:** 10 ta ssenariyning hammasi haqiqiy pul bilan o'tdi; zaxira tiklab ko'rildi.

---

## D. Dachalarni jalb qilish (1-fevral – 31-mart)

**Maqsad:** pilot hududida **20 ta** tekshirilgan, faol dacha. Bunga erishish uchun ~60 ta uy egasi bilan gaplashish kerak (taxminan har 3 tadan 1 tasi rozi bo'ladi deb olindi).

**Qayerdan topiladi:**
- OLX va Telegram'dagi e'lonlar (pilot hududi bo'yicha);
- tanishlar va qo'shnilar;
- hududdagi mahalla va do'konlar.

**Har bir dacha uchun tashrif (~1 soat):**
1. Dachani ko'rish: rasm, basseyn, xonalar, xavfsizlik (basseyn atrofi, elektr, gaz).
2. 15–20 ta rasm olish (kunduzi, hamma xonalar, basseyn, hovli, ko'cha).
3. Xaritadagi aniq nuqtani belgilash.
4. Narxlar: ish kuni, dam olish kuni, minimal kechalar soni, depozit, qoidalar.
5. Uy egasini kabinetda ro'yxatdan o'tkazish, uy egasi ofertasiga rozilik va to'lov kartasini kiritish.
6. Kelish kodi va "Muammo bor" qanday ishlashini tushuntirish.

**Uy egasiga taklif (asoschi uy egasi):**
- e'lon joylash bepul, rasmlarni o'zimiz olamiz;
- birinchi 3 oy davomida komissiya **7%** (keyin 10%);
- mehmon oldindan to'laydi, kelmay qolish yo'q;
- pul mehmon kelgan kuni kartaga o'tadi;
- OLX va Telegram'da ham sotishda davom eting, faqat Escape kalendarini yangilab turing.

> **Ilovada tayyor:** birinchi 100 ta uy egasi birinchi e'loni faol bo'lgan kundan 3 oy davomida avtomatik 7% to'laydi. Stavka har bir bronga yozib qo'yiladi va keyin o'zgarmaydi. Uy egasi kabinetida muddat ko'rsatiladi, ofertada 6.1-1-band. Sonini serverda `FOUNDER_HOSTS` sozlamasi bilan o'zgartirish mumkin.

**Uy egasiga yuboriladigan xabar (Telegram yoki OLX):**

> Assalomu alaykum! Men [Brend] loyihasidanman: Toshkent atrofidagi dachalarni onlayn bron qilish xizmati. Mehmon oldindan to'laydi, pul sizning kartangizga mehmon kelgan kuni o'tadi. E'lon joylash bepul, rasmlarni o'zimiz kelib olamiz. Birinchi 3 oy komissiya atigi 7%. Dachangizni ko'rgani shu hafta kelsam bo'ladimi?

**Tekshiruv nuqtasi D:** 20 ta dacha faol; har birida kamida 12 ta rasm, aniq nuqta va to'ldirilgan kalendar bor.

---

## E. Yopiq sinov (16–31-mart)

- Tanishlar, do'stlar va oila orqali **5–10 ta haqiqiy bron**. Ular odatdagidek to'laydi.
- Har bir bronidan keyin mehmon va uy egasidan 5 daqiqalik fikr so'rash: nima qiyin bo'ldi, nima tushunarsiz edi.
- Xatolar va noqulayliklarni tuzatish.

**Tekshiruv nuqtasi E:** kamida 5 ta bron yakunlandi, uy egalari pulni vaqtida oldi, jiddiy xato qolmadi.

---

## F. Pilot (1-aprel – 31-may)

**Ochiq ishga tushirish:**
- Telegram'dagi dam olish va oilaviy guruhlarga post joylash, 2–3 ta kanal bilan reklama kelishuvi.
- Instagram sahifasi: har bir dacha bo'yicha post va reels.
- Uy egalariga o'z sahifasi havolasini mijozlariga yuborishni so'rash.

**Har kuni (~1 soat):**
- yangi bronlar va murojaatlarni ko'rish (admin panel, "Diqqat talab qiladi");
- ertaga keladigan mehmonlar: uy egasi tayyormi;
- savollarga javob (maqsad: 1 soatdan kam).

**Har hafta:**
- raqamlar: bronlar, konversiya, bitta mijozni jalb qilish narxi, murojaatlar, bekor qilishlar;
- marketingdan qaysi kanal ishlayapti, qaysi biri yo'q;
- 2–3 ta yangi dacha qo'shish.

**Telegram post namunasi:**

> 🌿 Dam olish kunlari Chorvoqqa? [Brend]'da tekshirilgan dachalarni onlayn bron qiling: narx oldindan ma'lum, to'lov karta bilan, uy egasi bekor qilsa pul to'liq qaytadi. Birinchi brondan 50 000 so'm sovg'a. 👉 [havola]

**Pilot natijalari (31-may) bo'yicha qaror:**

| Natija | Qaror |
|---|---|
| ≥ 30 ta bron, murojaatlar < 3%, uy egalari mamnun | Mavsumga tayyorlanish: marketingni oshirish, 2-hudud, ichki chat va iCal |
| 15–30 ta bron | Kanallar va taklifni o'zgartirib, iyunni ham pilot sifatida o'tkazish |
| < 15 ta bron | To'xtab, sababini o'rganish: taklif (dachalar), narx yoki ishonch muammosimi |

---

## Kalendar ko'rinishida

| Hafta | A | B | C | D | E | F |
|---|---|---|---|---|---|---|
| 25-dek – 10-yan | ● | | | | | |
| 11–31-yan | | ● | | | | |
| 1–15-fev | | ● | ● | ● | | |
| 16-fev – 15-mar | | | ● | ● | | |
| 16–31-mar | | | | ● | ● | |
| aprel–may | | | | | | ● |

---

## Bugundan boshlab birinchi 5 ta ish

1. Brend nomini tanlash va domenni sotib olish.
2. 3 ta to'lov tashkilotiga yuqoridagi 7 ta savolni yuborish.
3. Yurist topish va unga 6 ta savolni yuborish.
4. Pilot hududini tanlash va OLX'dan 30 ta uy egasining ro'yxatini tuzish.
5. ~~Ilovaga "asoschi uy egasi" stavkasini (7%) qo'shish~~ — tayyor.

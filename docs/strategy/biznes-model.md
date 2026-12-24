# Escape biznes modeli va ishga tushirish rejasi

> Holati: 2026-yil 24-dekabr. Hujjatdagi hamma raqamlar **taxmin**. Ular Escape ilovasidagi parametrlar, OLX'dagi narxlar va ochiq manbalarga asoslangan. Har bir taxmin jadvalda belgilangan. Real shartnomalar (to'lov tashkiloti, SMS, ijara, ish haqi) imzolangach, ularni almashtirish kerak.
>
> Bog'liq hujjat: [raqobat-swot-risk.md](raqobat-swot-risk.md).

---

## 1. Qisqacha

- **Mahsulot:** Toshkent atrofidagi dachalarni oldindan onlayn to'lov bilan bron qilish. Pul uy egasiga mehmon kelgach o'tadi (kelish kodi, "Muammo bor" tugmasi).
- **Kim to'laydi:** uy egasi. Har bir bron summasidan **10% agent haqi** olinadi. Mehmon e'londagi narxni to'laydi, qo'shimcha to'lov yo'q.
- **Asosiy xulosa:** 10% komissiyadan to'lov tashkiloti, keshbek, baraban va bonuslar chiqarilgach, Escape'da bron summasining **taxminan 5–6%** qoladi. Shuning uchun keshbek darajalarini (hozir 5% gacha) qayta ko'rib chiqish kerak (6-bo'lim).
- **O'zini oqlash nuqtasi:** oyiga **~200 ta bron**. Bu kuniga taxminan 7 ta bron degani. Birinchi yilda bunga yozgi mavsumda yetish real.
- **Boshlash uchun kerakli mablag':** **~380–450 mln so‘m** (birinchi yildagi zararni va 3 oylik zaxirani qoplash uchun, 7-bo'lim).

---

## 2. Biznes model (Business Model Canvas)

| Blok | Escape |
|---|---|
| **Mijozlar segmentlari** | 1) Toshkentlik oilalar va do'stlar guruhlari (dam olish kunlari, bayramlar). 2) Korporativ tadbirlar (jamoa bilan dam olish). 3) Dacha egalari: 1–3 dachasi borlar, keyinroq 5+ dachasi bor "professional" egalar. |
| **Qiymat taklifi** | **Mehmon uchun:** e'lon tekshirilgan, narx oldindan ma'lum, pul himoyalangan (kelish kodi, "Muammo bor"), uy egasi bekor qilsa 100% qaytariladi, keshbek beriladi. **Uy egasi uchun:** to'langan bron (kelmay qolish yo'q), kalendar va chegirmalar, oylik hisobot, e'lon joylash bepul. |
| **Kanallar** | Veb-sayt va PWA, SEO (hududlar sahifalari), Instagram va Telegram reklama, uy egalariga to'g'ridan-to'g'ri borish (agentlar), tavsiya (keshbek). |
| **Mijozlar bilan munosabat** | Keshbek darajalari, "Omad barabani", "Muammo bor" orqali operator yordami, uy egasiga shaxsiy menejer (birinchi 100 ta dacha uchun). |
| **Daromad oqimlari** | 1) **Agent haqi 10%** (asosiy). 2) Keyinroq: e'lonni yuqoriga chiqarish (TOP), professional fotosessiya, hamkorlar xizmati (transfer, mangal to'plami, oziq-ovqat yetkazish), korporativ bronlar. |
| **Asosiy resurslar** | Platforma (tayyor: bron, to'lov, kabinetlar, admin), tekshirilgan e'lonlar bazasi, brend, operator jamoasi. |
| **Asosiy faoliyat** | Uy egalarini jalb qilish va e'lonlarni tekshirish, mehmonlarni jalb qilish, murojaatlarni hal qilish, to'lovlarni nazorat qilish. |
| **Asosiy hamkorlar** | To'lov tashkiloti (Payme, Click, Uzum: bo'lib to'lash va kechiktirib o'tkazish), SMS provayder (Eskiz va boshqalar), hosting, yurist va buxgalter, fotograflar, transfer va yetkazish xizmatlari. |
| **Xarajatlar tuzilmasi** | O'zgaruvchan: to'lov tashkiloti komissiyasi, keshbek, baraban sovg'alari, SMS, operator vaqti. Doimiy: jamoa, marketing, server, buxgalteriya va yurist. |

---

## 3. Bitta bron iqtisodi (unit economics)

**Bronning o'rtacha summasi (taxmin):** 2 kecha × 1 400 000 so'm = **2 800 000 so'm**. OLX'da Chorvoq va Chimyondagi dachalar kechasiga taxminan 850 000 dan 2 400 000 so'mgacha turadi; dam olish kunlari qimmatroq.

| Qator | Hisob | So'm | Bron summasidan | Manba |
|---|---|---:|---:|---|
| Agent haqi | 10% | **280 000** | 10,0% | Ilova: `COMMISSION = 0.1` |
| − To'lov tashkiloti | ~1,2% (taxmin) | −33 600 | −1,2% | Savdo uchun o'rtacha ~1% va undan yuqori; UzQR'da 0,65%. Payme/Click bilan shartnomada aniqlanadi |
| − Keshbek | o'rtacha ~1,8%, shundan ~70% ishlatiladi | −35 300 | −1,3% | Ilova: darajalar 1–5%; ishlatilish ulushi taxmin |
| − "Omad barabani" | cheklov 15% × 280 000 = 42 000, o'rtacha ~60% | −25 200 | −0,9% | Ilova: `WHEEL_SHARE = 0.15` |
| − Xush kelibsiz bonusi | 50 000 × yangi mijozlar ~50% × ishlatilishi ~60% | −15 000 | −0,5% | Ilova: `WELCOME_BONUS = 50 000` |
| − SMS | ~6 ta SMS × ~200 so'm (taxmin) | −1 200 | ~0% | Narx eskiz.uz tarifida aniqlanadi |
| − Operator vaqti | ~20 daqiqa × ~50 000 so'm/soat | −16 700 | −0,6% | Ish haqi taxmini |
| **Escape'da qoladi (hissa)** | | **≈153 000** | **≈5,5%** | |

**Muhim jihatlar:**
- Keshbekning **Platina darajasi (5%)** komissiyaning yarmini oladi. 4–5 marta kelgan sodiq mijozda Escape'ning ulushi **~2–3%** gacha tushadi.
- Uy egasi bekor qilsa yoki murojaat mehmon foydasiga hal bo'lsa, Escape hech narsa olmaydi, lekin operator vaqti sarflanadi.
- Baraban va bonus marketing xarajati hisoblanadi. Ular yangi mijoz jalb qilish narxini (CAC) kamaytirishi kerak, aks holda ularni qisqartirish kerak.

---

## 4. Doimiy xarajatlar (oyiga, taxmin)

| Xarajat | 1-bosqich (pilot) | 2-bosqich (mavsum) | Izoh |
|---|---:|---:|---|
| Asoschi | 0 | 0 | Birinchi yil ish haqisiz deb olindi |
| Operator / qo'llab-quvvatlash | 7 mln | 14 mln (2 kishi) | Mavsumda dam olish kunlari ham ishlaydi |
| Uy egalarini jalb qilish (agent, foiz asosida) | 3 mln | 5 mln | Har bir jalb qilingan faol dacha uchun bonus |
| Marketing (Instagram, Telegram, blogerlar) | 15 mln | 30 mln | Mavsumda ko'paytiriladi |
| Server, domen, pochta, SMS bazasi | 0,7 mln | 1 mln | VPS, zaxira nusxa |
| Buxgalteriya xizmati | 2,5 mln | 2,5 mln | Autsorsing |
| **Jami** | **≈28 mln** | **≈52 mln** | |

**Bir martalik xarajatlar (≈50–60 mln):**
- MChJ ro'yxatdan o'tkazish va bank hisobi;
- ofertalarni yurist tekshiruvi (≈10–20 mln);
- brend va logotip, domen;
- birinchi 100 ta dacha uchun bepul professional fotosessiya (≈300 000 × 100 = 30 mln). Bu ham taklif muammosini hal qiladi, ham e'lon sifatini oshiradi.

---

## 5. O'zini oqlash nuqtasi va ssenariylar

**O'zini oqlash nuqtasi:** 28 mln ÷ 153 000 ≈ **185 bron/oy** (pilot). Mavsumda 52 mln ÷ 153 000 ≈ **340 bron/oy**.

### 2027-yil, 3 ta ssenariy

| | Pessimistik | Asosiy | Optimistik |
|---|---:|---:|---:|
| Faol dachalar (yil oxirida) | 80 | 200 | 400 |
| Bronlar soni (yil) | 1 000 | 2 500 | 5 000 |
| Bronlar summasi (GMV) | 2,8 mlrd | 7,0 mlrd | 14,0 mlrd |
| Agent haqi (10%) | 280 mln | 700 mln | 1 400 mln |
| Escape hissasi (~5,5%) | 153 mln | 383 mln | 765 mln |
| Doimiy xarajatlar (yil) | 340 mln | 400 mln | 540 mln |
| Bir martalik xarajatlar | 55 mln | 55 mln | 55 mln |
| **Yil natijasi** | **≈ −240 mln** | **≈ −70 mln** | **≈ +170 mln** |

**Mavsum bo'yicha taqsimot (asosiy ssenariy, taxmin):**

| Oylar | Ulushi | Bronlar | Izoh |
|---|---:|---:|---|
| Yanvar–Mart | 10% | 250 | Yangi yil (yanvar boshi), Navro'z; Chimyonda qishki dam olish |
| Aprel–May | 15% | 375 | Pilot, may bayramlari |
| Iyun–Avgust | 50% | 1 250 | Asosiy mavsum: basseyn, Chorvoq |
| Sentabr–Dekabr | 25% | 625 | Kuz, korporativ tadbirlar, Yangi yil oldi |

**Xulosa:** asosiy ssenariyda birinchi yil kichik zarar bilan yakunlanadi, yozda esa o'zini oqlaydi. Ikkinchi yilda sodiq mijozlar va qayta bronlar hisobiga foydaga chiqish kutiladi.

---

## 6. Narx siyosati: tavsiyalar

1. **Agent haqini 10% da qoldirish.** Raqobatchilar katalog sifatida 0% yoki obuna bilan ishlaydi. Lekin ular to'lov kafolatini bermaydi. Uy egasiga 10% evaziga beriladigan qiymat: oldindan to'langan bron, kelmay qolish yo'q, reklama bepul.
2. **"Asoschi uy egasi" taklifi.** Birinchi 100 ta dacha uchun 3 oy davomida **7%** komissiya, bepul fotosessiya va shaxsiy menejer. Bu taklif muammosini (R2) yopish uchun.
3. **Keshbek darajalarini qisqartirish** (eng muhim tavsiya). Hozir 1 → 2 → 3 → 4 → 5%. Tavsiya: **1 → 2 → 3%**, yuqori darajalarda pul o'rniga imtiyozlar (bepul bekor qilish, birinchi navbatda yordam, maxsus chegirmalar). Shunda sodiq mijozda ham Escape ulushi ~4% dan kam bo'lmaydi.
4. **Barabanni o'lchab borish.** Agar baraban qayta bronlarni kamida 10% ga oshirmasa, cheklovni 15% dan 10% ga tushirish.
5. **Qo'shimcha daromad (2-yil):**
   - e'lonni yuqoriga chiqarish (TOP): haftasiga 50–100 ming so'm;
   - professional fotosessiya uy egasi hisobidan;
   - hamkorlar: transfer, mangal to'plami, oziq-ovqat yetkazish (har bir buyurtmadan 10–15%);
   - korporativ bronlar: shartnoma asosida, bitta hisob-faktura bilan.

---

## 7. Moliyalashtirish

| Ehtiyoj | Summa | Izoh |
|---|---:|---|
| Bir martalik xarajatlar | 55 mln | 4-bo'lim |
| Pessimistik ssenariydagi birinchi yil zarari | 240 mln | 5-bo'lim |
| Zaxira (3 oylik doimiy xarajat) | 85–150 mln | Mavsum kechiksa |
| **Jami** | **≈380–450 mln so‘m** | |

**Manbalar:** shaxsiy mablag', farishta investor (biznes-angel), IT Park startap dasturlari va grantlari (shartlarini alohida tekshirish kerak). Mehmon pullari **hech qachon** aylanma mablag' sifatida ishlatilmaydi: ular to'lov tashkilotida turadi va bo'lib o'tkaziladi.

---

## 8. Ishga tushirish rejasi

| Bosqich | Muddat | Nima qilinadi | Tugash mezoni |
|---|---|---|---|
| **0. Tayyorgarlik** | 2027-yil yanvar–mart | MChJ, bank hisobi; yurist ofertalarni tekshiradi; to'lov tashkiloti bilan bo'lib va kechiktirib o'tkazish shartnomasi; SMS provayder; brend va domen; VPS ishga tushadi (`deploy/`). Chorvoq va Chimyonda 50–100 ta dachani jalb qilish, fotosessiya | Real to'lov test rejimida o'tadi; 50 ta e'lon tekshirilgan |
| **1. Pilot** | aprel–may | Navro'z va may bayramlari; 1–2 hudud; marketing kichik byudjet bilan; har hafta raqamlarni ko'rib chiqish | 150+ bron; murojaatlar < 3%; uy egasi bekor qilishlari < 3% |
| **2. Mavsum** | iyun–avgust | Marketing kuchaytiriladi; 2-operator; rus tili; ichki chat; iCal sinxronlash | Oyiga 300+ bron; mavsumda o'zini oqlash |
| **3. Mavsumdan tashqari** | sentabr–dekabr | Zomin va Bo'stonliq; korporativ bronlar; Yangi yil kampaniyasi; Telegram bot; mobil ilova | 200+ faol dacha; qayta bronlar 25%+ |
| **4. Kengayish** | 2028-yil | Samarqand va boshqa viloyatlar, keyin Markaziy Osiyo (Qozog'iston, Qirg'iziston); qo'shimcha daromad oqimlari | Bir nechta hududda foyda |

---

## 9. Kuzatiladigan ko'rsatkichlar

| Ko'rsatkich | Maqsad (1-yil) | Nega muhim |
|---|---|---|
| Faol (tekshirilgan) dachalar | 200 | Taklif: mehmon tanlov ko'rsa keladi |
| Qidiruvdan bronga konversiya | 2–3% | Mahsulot va narx sifati |
| Escape'ning sof ulushi (hissa / GMV) | ≥ 5% | Keshbek va baraban iqtisodni yemayaptimi |
| Mehmon jalb qilish narxi (CAC) | < 100 000 so'm | Birinchi bron hissasidan (~153 000) kam bo'lishi kerak |
| Uy egasi jalb qilish narxi | < 500 000 so'm | Fotosessiya va agent bonusi bilan birga |
| Qayta bronlar ulushi | 25%+ | Keshbek ishlayaptimi |
| "Muammo bor" murojaatlari | < 3% | E'lon sifati, uy egasi intizomi |
| Uy egasi bekor qilishlari | < 3% | Ishonch (R17) |
| Platformadan tashqari kelishuv belgilari | kamayib boradi | Chetlab o'tish (R1) |

---

## 10. Keyingi qadamlar (sizning qarorlaringiz)

1. Brend nomini tanlash (domen bilan birga).
2. MChJ ochish va yuristni tanlash.
3. To'lov tashkilotini tanlash: bo'lib o'tkazish va kechiktirib o'tkazish (split, hold) imkoniyati borligi asosiy shart.
4. Keshbek darajalarini qisqartirish bo'yicha qaror (6-bo'lim, 3-band). Qaror qabul qilinsa, ilovada bitta jadval o'zgaradi.
5. Pilot hududi: Chorvoq yoki Chimyon.

---

## Manbalar

- [OLX: Chorvoq va Chimyon dacha ijarasi e'lonlari](https://www.olx.uz/nedvizhimost/q-dacha-ijara/)
- [Kun.uz: O'zbekistonda to'lovlar va bozor yetakchilari (2026)](https://kun.uz/en/news/2026/05/19/how-do-people-in-uzbekistan-pay-and-who-leads-the-market)
- [UzDaily: UzQR va 0,65% komissiya](https://www.uzdaily.uz/en/central-bank-uzqr-to-unify-payment-systems-and-reduce-business-commissions-to-065/)
- [Kun.uz: majburiy QR to'lov tizimi (2026)](https://kun.uz/en/news/2026/06/23/uzbekistan-rolls-out-mandatory-qr-payment-system-charging-merchants-on-each-transaction-a21a28)
- [Zamin.uz: Payme komissiyasi nega oshdi](https://zamin.uz/en/uzbekistan/174916-why-has-the-payme-commission-increased.html)
- [Markaziy bank: to'lov xizmatlari tariflari](https://cbu.uz/en/payment-systems/tariffs-for-payment-services)
- [KPMG: to'lov tashkilotlari sharhi (2026)](https://kpmg.com/uz/en/insights/2026/09/overview-of-payment-organizations.html)
- [Eskiz SMS: tariflar eskiz.uz saytida (Bitrix24 ilova sahifasi)](https://www.bitrix24.ru/apps/app/vebpult.eskiz_sms_shlyuz_uzbekistan/)

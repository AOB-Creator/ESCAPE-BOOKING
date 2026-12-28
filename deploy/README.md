# Escape’ni VPS’ga joylash

Hammasi bitta serverda, Docker bilan ishlaydi:

| Xizmat | Vazifasi |
| --- | --- |
| `web` | Caddy: sayt, HTTPS sertifikati (o‘zi oladi va yangilaydi), `/api` ni serverga uzatadi |
| `api` | Node server (bronlar, to‘lov, SMS, ballar) |
| `db` | PostgreSQL 17 — tashqaridan yopiq |
| `backup` | Har kuni 03:30 da baza va rasmlar zaxirasi `deploy/backups` ga |

Shaxsga doir ma’lumotlar (telefon, ism, bronlar) shu serverda saqlanadi — shuning uchun VPS
**O‘zbekiston hududidagi data markazda** bo‘lishi kerak.

## 1. Kerakli narsalar

- VPS: Ubuntu 22.04 yoki 24.04, kamida 2 GB RAM, 2 vCPU, 40 GB disk.
- Domen (masalan `escape.uz`) va uning DNS sozlamalariga kirish.
- Eskiz.uz akkaunti (SMS), WLCM shartnomasi (to‘lov) — ular bo‘lmaguncha quyidagi “Sinov rejimi”ga qarang.

## 2. DNS

Domen sozlamalarida ikkita **A** yozuv qo‘shing, ikkalasi VPS IP manziliga:

```
escape.uz       A   <VPS IP>
www.escape.uz   A   <VPS IP>
```

Tekshirish: `ping escape.uz` VPS manzilini ko‘rsatishi kerak (yangilanish bir necha daqiqadan bir necha soatgacha).

## 3. Serverni tayyorlash (bir marta)

```sh
ssh root@<VPS IP>
git clone https://github.com/aob-creator/escape-booking.git /opt/escape
cd /opt/escape
git checkout claude/modest-ptolemy-h7vh4d   # yoki asosiy branch
sh deploy/install.sh                         # Docker, firewall (22, 80, 443), avtomatik xavfsizlik yangilanishlari
```

Repo yopiq bo‘lsa, GitHub’da [deploy key](https://docs.github.com/en/authentication/connecting-to-github-with-ssh/managing-deploy-keys) qo‘shib, `git@github.com:...` manzil bilan klonlang.

## 4. Sozlamalar

```sh
cd /opt/escape/deploy
cp .env.example .env
nano .env
```

- `DOMAIN` — domeningiz, `https://` va `www` siz.
- `POSTGRES_PASSWORD`, `JWT_SECRET`, `PAYMENT_WEBHOOK_SECRET` — har biri uchun `openssl rand -hex 32`
  natijasini qo‘ying. Bu qiymatlarni hech kimga yubormang va chatga yozmang.
- `ADMIN_PHONES` — admin panelga kiradigan raqamlar.
- `.env` git’ga tushmaydi (`.gitignore` da).

## 5. Ishga tushirish

```sh
docker compose up -d --build     # birinchi build 3–5 daqiqa
docker compose ps                # hammasi "Up", api va db "healthy"
curl https://escape.uz/api/health
```

Saytni oching: `https://escape.uz`. Sertifikat birinchi so‘rovda bir necha soniyada olinadi.

## 6. Yangilash

```sh
cd /opt/escape && git pull && cd deploy && docker compose up -d --build
```

Baza migratsiyalari server ishga tushganda avtomatik qo‘llanadi. Yangilashdan oldin zaxira olish tavsiya qilinadi
(pastga qarang).

## 7. Kundalik ishlar

```sh
docker compose logs -f api            # server loglari (xatolar, to‘lov webhook’lari)
docker compose logs --tail 50 web     # sertifikat va so‘rovlar
docker compose restart api
docker compose exec db psql -U escape escape   # baza konsoli
```

## 8. Zaxira va tiklash

Zaxiralar: `deploy/backups/db_YYYY-MM-DD_HHMM.dump` va `uploads_....tar.gz`, `BACKUP_KEEP_DAYS` (14) kun saqlanadi.

**Muhim:** zaxira shu serverning o‘zida turadi. Disk buzilsa, u ham yo‘qoladi. Haftasiga kamida bir marta
boshqa joyga ko‘chiring (O‘zbekistondagi boshqa server yoki saqlash xizmati), masalan:

```sh
rsync -a /opt/escape/deploy/backups/ backup-user@<boshqa server>:/backups/escape/
```

Hozir zaxira olish:

```sh
docker compose exec backup sh -c 'pg_dump --format=custom --file=/backups/db_manual.dump'
```

Bazani tiklash (joriy ma’lumotlar zaxiradagisiga almashtiriladi):

```sh
docker compose stop api
docker compose exec -T db pg_restore -U escape -d escape --clean --if-exists < backups/db_2026-12-24_0330.dump
docker compose start api
```

Rasmlarni tiklash:

```sh
docker compose cp backups/uploads_2026-12-24_0330.tar.gz api:/tmp/u.tar.gz
docker compose exec api tar -xzf /tmp/u.tar.gz -C /app/uploads
```

## 9. Sinov rejimi (SMS va to‘lov ulanmaguncha)

`.env` da `DEMO_MODE=true` va `SMS_PROVIDER=console` qo‘yilsa, kod har doim `1234`, to‘lov — test sahifasi
(pul yechilmaydi). **Bu holatda sayt manzilini begonalarga bermang:** istalgan odam istalgan raqam bilan
kira oladi. Haqiqiy foydalanuvchilar uchun: `DEMO_MODE=false`, `SMS_PROVIDER=eskiz`, WLCM adapteri ulangan
bo‘lishi kerak.

## 9.1. Telegram orqali kirish (bepul)

Mehmon “Telegram orqali kirish”ni bosadi, botda “📱 Raqamni yuborish” tugmasini bosadi — raqamni
Telegram o‘zi tasdiqlaydi, SMS kerak emas. SMS bilan kirish ham ishlayveradi.

1. Telegram’da @BotFather → `/newbot` → nom (masalan, *Escape*) va username (masalan, `escape_uz_bot`).
   BotFather bergan tokenni **hech kimga va hech qaysi chatga yubormang** — faqat serverdagi `.env` ga yozing.
2. `.env` da: `TELEGRAM_BOT_TOKEN=<token>`, `TELEGRAM_BOT_NAME=escape_uz_bot`,
   `TELEGRAM_WEBHOOK_SECRET=` ga `openssl rand -hex 32` natijasi. So‘ng `docker compose up -d`.
3. Telegram’ga xabarlarni serverga yuborishni aytish (serverda, bir marta):

   ```sh
   set -a; . ./.env; set +a
   curl -s "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
     -d "url=https://$DOMAIN/api/telegram/webhook" \
     -d "secret_token=$TELEGRAM_WEBHOOK_SECRET" \
     -d 'allowed_updates=["message"]'
   ```

   Javob `{"ok":true,...}` bo‘lishi kerak. Tekshirish: `curl -s "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/getWebhookInfo"`.
4. Saytdagi kirish sahifasida “Telegram orqali kirish” tugmasi o‘zi paydo bo‘ladi.

Faqat +998 raqamlar qabul qilinadi. Bot faqat egasining o‘z kontaktini qabul qiladi (boshqa birovning
kontakt kartasini yuborib kirib bo‘lmaydi). Havola 10 daqiqa amal qiladi va bir marta ishlatiladi.

## 10. Google va Yandex (SEO)

Sayt o‘zi tayyorlaydi:

- `https://DOMAIN/robots.txt` va `https://DOMAIN/sitemap.xml` — barcha faol dachalar, hudud sahifalari (`/results?region=chimyon`) va hujjatlar;
- dacha sahifalari (`/dacha/...`) serverdan sarlavha, tavsif, rasm, narx va schema.org ma’lumoti bilan keladi — Google, Yandex va Telegram/WhatsApp’dagi havola ko‘rinishi uchun;
- shaxsiy sahifalar (profil, bronlar, kabinet, admin) `noindex`.

Saytni ishga tushirgandan keyin bir marta:

1. **Google Search Console** (search.google.com/search-console): domenni qo‘shing (DNS TXT yozuvi bilan tasdiqlanadi), «Sitemaps» bo‘limiga `sitemap.xml` ni yuboring.
2. **Yandex Webmaster** (webmaster.yandex.ru): saytni qo‘shing, tasdiqlang, «Indexing → Sitemap files» ga `https://DOMAIN/sitemap.xml` ni qo‘shing. «Regional» bo‘limida mintaqa: O‘zbekiston.
3. Telegram’da biror dacha havolasini yuborib, rasm va narx chiqishini tekshiring. Eski ko‘rinish qolsa, @WebpageBot’ga havolani yuboring — Telegram keshni yangilaydi.

## Xavfsizlik

- Faqat 22, 80, 443 portlar ochiq; PostgreSQL tashqaridan ko‘rinmaydi.
- SSH uchun parol o‘rniga kalit ishlating va `PasswordAuthentication no` qo‘ying.
- Server IP bo‘yicha cheklaydi: SMS kod — 15 daqiqada 10 ta, kodni tekshirish — 30 ta, umumiy — daqiqasiga 300 so‘rov.
- Caddy HSTS, `X-Frame-Options` va boshqa xavfsizlik sarlavhalarini qo‘shadi.

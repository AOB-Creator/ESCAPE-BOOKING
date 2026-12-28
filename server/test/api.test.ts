import { metresBetween } from '../../src/app/core/geo';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { TERMS_VERSION } from '../../src/app/core/legal';
import { nextFriday } from '../../src/app/core/pricing';
import { addDays, todayIso } from '../../src/app/core/util/format';
import { buildApp } from '../src/app';
import { loadConfig, type Config } from '../src/config';
import { openDatabase, type Database } from '../src/db/client';
import { seed } from '../src/db/seed';
import { bookings, paymentSplits, payments as paymentsTable, prizeSpins, users } from '../src/db/schema';
import { hostPayout } from '../../src/app/core/pricing';
import { eq } from 'drizzle-orm';
import { FakePayments } from '../src/lib/payments';
import { LocalStorage } from '../src/lib/storage';

const sent: { phone: string; text: string }[] = [];
/** What the prize wheel draws next (0 → the first prize in the list). */
let wheel = 0.5;

/** Messages the fake Telegram bot "sent". */
const tgSent: { chatId: number; text: string; markup?: unknown }[] = [];
const fakeBot = { username: 'escape_test_bot', send: async (chatId: number, text: string, markup?: unknown) => void tgSent.push({ chatId, text, markup }) };

async function start(overrides: Partial<Config>, withBot = false) {
  const uploadDir = mkdtempSync(join(tmpdir(), 'escape-up-'));
  const config = loadConfig({ pgliteDir: 'memory://', databaseUrl: '', uploadDir, publicUrl: 'http://test', ...overrides });
  const database = await openDatabase(config);
  await seed(database.db);
  const payments = new FakePayments(config.publicUrl, config.payments.webhookSecret);
  const app = await buildApp({
    config,
    db: database.db,
    sms: { send: async (phone, text) => void sent.push({ phone, text }) },
    ...(withBot ? { telegram: fakeBot } : {}),
    payments,
    storage: new LocalStorage(uploadDir, config.publicUrl),
    random: () => wheel,
  });
  return { app, database, payments };
}

/** Presses a button on the test provider's payment page, like the guest would. */
async function pay(app: FastifyInstance, booking: { checkoutUrl: string }, result: 'paid' | 'failed' = 'paid') {
  const url = new URL(booking.checkoutUrl).pathname;
  const page = await app.inject(url);
  assert.equal(page.statusCode, 200);
  const r = await app.inject({ method: 'POST', url, payload: `result=${result}`, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
  assert.equal(r.statusCode, 303, r.body);
  return r;
}

async function login(app: FastifyInstance, phone: string, name: string, code?: string) {
  const r1 = await app.inject({ method: 'POST', url: '/api/auth/code', payload: { phone } });
  assert.equal(r1.statusCode, 200, r1.body);
  const smsCode = code ?? r1.json().demoCode ?? sent.at(-1)!.text.match(/\d{4}/)![0];
  const r2 = await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { phone, code: smsCode, acceptTerms: true } });
  assert.equal(r2.statusCode, 200, r2.body);
  const { token, needsName } = r2.json();
  const auth = { authorization: `Bearer ${token}` };
  if (needsName) await app.inject({ method: 'PATCH', url: '/api/me', headers: auth, payload: { name } });
  return auth;
}

const listing = (photos: string[]) => ({
  name: 'Test Ko‘l Dachasi',
  region: 'chorvoq',
  village: 'Yangiqo‘rg‘on',
  type: 'kottej',
  maxGuests: 8,
  bedrooms: 3,
  beds: 5,
  baths: 2,
  areaM2: 160,
  pricePerNight: 1_800_000,
  weekendPrice: 2_500_000,
  minNights: 1,
  deposit: 500_000,
  checkInTime: '14:00',
  checkOutTime: '12:00',
  amenities: ['pool', 'sauna', 'jacuzzi', 'kazan'],
  rules: ['Baland musiqa 23:00 gacha'],
  description: 'Chorvoq suv omboriga 3 daqiqalik yo‘lda, basseyn va sauna bor, katta hovli.',
  photos,
  phones: ['90 111 22 33', '+998 93 444 55 66'],
  guestTypes: ['mixed', 'family'],
  houseRules: { alcohol: false, pets: false, marriageCert: true },
  acceptOffer: true,
});

const PH = ['https://x.test/1.jpg', 'https://x.test/2.jpg', 'https://x.test/3.jpg'];
const fri = nextFriday();
const sun = addDays(fri, 2);

describe('demo mode', () => {
  let app: FastifyInstance;
  let database: Database;
  let payments: FakePayments;
  before(async () => ({ app, database, payments } = await start({ demo: true, founderHosts: 0 })));
  after(async () => {
    await app.close();
    await database.close();
  });

  it('health', async () => {
    const r = await app.inject('/api/health');
    assert.deepEqual(r.json(), { ok: true, demo: true });
  });

  it('rejects a wrong code and a bad phone', async () => {
    await app.inject({ method: 'POST', url: '/api/auth/code', payload: { phone: '901112233' } });
    const wrong = await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { phone: '901112233', code: '9999' } });
    assert.equal(wrong.statusCode, 400);
    assert.equal(wrong.json().error, 'wrong_code');
    const bad = await app.inject({ method: 'POST', url: '/api/auth/code', payload: { phone: '123' } });
    assert.equal(bad.json().error, 'bad_phone');
  });

  it('new user gets the welcome bonus and a name', async () => {
    const auth = await login(app, '+998 90 111 11 11', 'Alisher');
    const me = await app.inject({ url: '/api/me', headers: auth });
    assert.equal(me.json().name, 'Alisher');
    assert.equal(me.json().phone, '+998901111111');
    const acc = (await app.inject({ url: '/api/loyalty', headers: auth })).json();
    assert.equal(acc.balance, 50_000);
  });

  it('lists seeded dachas without auth, and requires auth for bookings', async () => {
    const list = (await app.inject('/api/dachas')).json();
    assert.equal(list.length, 9);
    assert.equal((await app.inject('/api/bookings')).statusCode, 401);
  });

  it('prices on the server, holds the nights while the guest pays, and confirms on the webhook', async () => {
    const auth = await login(app, '901111111', 'Alisher');
    const r = await app.inject({
      method: 'POST',
      url: '/api/bookings',
      headers: auth,
      payload: { dachaId: 'chimyon-tog-dachasi', checkIn: fri, checkOut: sun, guests: 6, usePoints: true, paymentMethod: 'payme' },
    });
    assert.equal(r.statusCode, 201, r.body);
    const b = r.json();
    assert.equal(b.status, 'awaiting_payment');
    assert.ok(b.checkoutUrl.startsWith('http://test/api/payments/fake/'));
    assert.equal(b.subtotal, 6_000_000); // 2 weekend nights × 3 000 000
    // The wallet pays up to 5% (here the whole 50 000 welcome bonus); 1% cashback on the first stay.
    assert.equal(b.pointsUsed, 50_000);
    assert.equal(b.paid, 5_950_000);
    assert.equal(b.pointsEarned, 59_500);
    let acc = (await app.inject({ url: '/api/loyalty', headers: auth })).json();
    assert.equal(acc.balance, 0, 'held for this checkout');
    assert.equal(acc.pending, 0);
    const mine = (await app.inject({ url: '/api/bookings', headers: auth })).json();
    assert.equal(mine[0].checkoutUrl, b.checkoutUrl);
    assert.equal(mine[0].location, undefined, 'no exact point before payment');
    const exact = { lat: 41.548, lng: 70.012 };
    for (const shown of [(await app.inject('/api/dachas/chimyon-tog-dachasi')).json().location, (await app.inject('/api/dachas')).json().find((d: { id: string }) => d.id === 'chimyon-tog-dachasi').location]) {
      const off = metresBetween(exact, shown);
      assert.ok(off > 60 && off < 400, `public point is approximate, ${Math.round(off)} m off`);
    }

    // A forged webhook is refused.
    const forged = await app.inject({
      method: 'POST',
      url: '/api/payments/webhook/fake',
      headers: { 'content-type': 'application/json', 'x-escape-signature': 'ab'.repeat(32) },
      payload: JSON.stringify({ paymentId: b.id, providerRef: 'x', status: 'paid', amount: 6_000_000 }),
    });
    assert.equal(forged.statusCode, 401);

    const back = await pay(app, b);
    assert.equal(back.headers.location, `http://localhost:4200/bookings?booking=${b.id}`);
    const paid = (await app.inject({ url: '/api/bookings', headers: auth })).json()[0];
    assert.equal(paid.status, 'pending');
    assert.equal(paid.checkoutUrl, undefined);
    assert.deepEqual(paid.location, exact, 'paid booking carries the exact point');
    acc = (await app.inject({ url: '/api/loyalty', headers: auth })).json();
    assert.equal(acc.balance, 0);
    assert.equal(acc.pending, 59_500);
    // The page is closed now, and a repeated notification changes nothing.
    const closed = await app.inject({ method: 'POST', url: new URL(b.checkoutUrl).pathname, payload: 'result=paid', headers: { 'content-type': 'application/x-www-form-urlencoded' } });
    assert.equal(closed.statusCode, 303);
    assert.equal((await app.inject({ url: '/api/loyalty', headers: auth })).json().pending, 59_500);

    const busy = (await app.inject('/api/dachas/busy')).json();
    assert.ok(busy['chimyon-tog-dachasi'].some((x: { from: string }) => x.from === fri));

    const other = await login(app, '902222222', 'Nilufar');
    const clash = await app.inject({
      method: 'POST',
      url: '/api/bookings',
      headers: other,
      payload: { dachaId: 'chimyon-tog-dachasi', checkIn: addDays(fri, 1), checkOut: addDays(fri, 3), guests: 2, usePoints: false, paymentMethod: 'click' },
    });
    assert.equal(clash.statusCode, 409);
    assert.equal(clash.json().error, 'dates_taken');
  });

  it('releases the nights when payment fails or the hold runs out, and refunds a late payment that lost them', async () => {
    const a = await login(app, '904444441', 'Dilshod');
    const b = await login(app, '904444442', 'Sardor');
    const payload = { dachaId: 'zomin-archazor', checkIn: addDays(fri, 28), checkOut: addDays(fri, 30), guests: 2, paymentMethod: 'click' };
    const book = (h: Record<string, string>) => app.inject({ method: 'POST', url: '/api/bookings', headers: h, payload });

    const first = (await book(a)).json();
    assert.equal((await book(b)).statusCode, 409);
    await pay(app, first, 'failed');
    assert.deepEqual((await app.inject({ url: '/api/bookings', headers: a })).json(), []);

    const second = (await book(a)).json();
    await database.db.update(bookings).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(bookings.id, second.id));
    const third = await book(b);
    assert.equal(third.statusCode, 201, third.body);
    await pay(app, third.json());
    // The first guest pays after their hold expired and the nights went to someone else.
    await pay(app, second);
    assert.deepEqual(payments.refunds.at(-1), { paymentId: new URL(second.checkoutUrl).pathname.split('/').pop(), amount: second.paid });
    assert.deepEqual((await app.inject({ url: '/api/bookings', headers: a })).json(), []);
    assert.equal((await app.inject({ url: '/api/bookings', headers: b })).json()[0].status, 'pending');
  });

  it('lets only one of two simultaneous bookings through', async () => {
    const a = await login(app, '903333333', 'Aziz');
    const b = await login(app, '904444444', 'Bekzod');
    const payload = { dachaId: 'zomin-archazor', checkIn: addDays(fri, 14), checkOut: addDays(fri, 16), guests: 4, usePoints: false, paymentMethod: 'uzum' };
    const res = await Promise.all([a, b].map((headers) => app.inject({ method: 'POST', url: '/api/bookings', headers, payload })));
    assert.deepEqual(res.map((r) => r.statusCode).sort(), [201, 409]);
  });

  it('validates guests, minimum stay and past dates', async () => {
    const auth = await login(app, '901111111', 'Alisher');
    const base = { dachaId: 'beldersoy-shale', usePoints: false, paymentMethod: 'payme' };
    const tooMany = await app.inject({ method: 'POST', url: '/api/bookings', headers: auth, payload: { ...base, checkIn: addDays(fri, 21), checkOut: addDays(fri, 23), guests: 7 } });
    assert.equal(tooMany.statusCode, 400);
    const short = await app.inject({ method: 'POST', url: '/api/bookings', headers: auth, payload: { ...base, checkIn: addDays(fri, 21), checkOut: addDays(fri, 22), guests: 2 } });
    assert.match(short.json().message, /Kamida 2 kecha/);
    const past = await app.inject({ method: 'POST', url: '/api/bookings', headers: auth, payload: { ...base, checkIn: '2020-01-01', checkOut: '2020-01-03', guests: 2 } });
    assert.equal(past.statusCode, 400);
  });

  it('host flow: upload, list, review, approve, block, booking, arrival', async () => {
    const host = await login(app, '905555555', 'Sardor');
    const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000', 'hex');
    const boundary = 'x-boundary';
    const body = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="a.png"\r\nContent-Type: image/png\r\n\r\n`),
      png,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const up = await app.inject({ method: 'POST', url: '/api/uploads', headers: { ...host, 'content-type': `multipart/form-data; boundary=${boundary}` }, payload: body });
    assert.equal(up.statusCode, 201, up.body);
    const url = up.json().url as string;
    assert.match(url, /^http:\/\/test\/uploads\/.+\.png$/);
    const served = await app.inject(url.replace('http://test', ''));
    assert.equal(served.statusCode, 200);

    const invalid = await app.inject({ method: 'POST', url: '/api/host/listings', headers: host, payload: { ...listing([url]), name: 'X' } });
    assert.equal(invalid.statusCode, 400);
    const dataUrl = await app.inject({ method: 'POST', url: '/api/host/listings', headers: host, payload: listing(['data:image/png;base64,AA', url, url]) });
    assert.equal(dataUrl.statusCode, 400);

    const abroad = await app.inject({ method: 'POST', url: '/api/host/listings', headers: host, payload: { ...listing([url, url, url]), location: { lat: 48.85, lng: 2.35 } } });
    assert.equal(abroad.statusCode, 400, 'map point must be in Uzbekistan');

    const created = await app.inject({ method: 'POST', url: '/api/host/listings', headers: host, payload: { ...listing([url, url, url]), location: { lat: 41.5512, lng: 70.0211 } } });
    assert.equal(created.statusCode, 201, created.body);
    const d = created.json();
    assert.deepEqual(d.location, { lat: 41.5512, lng: 70.0211 });
    assert.ok((await app.inject('/api/dachas/chimyon-tog-dachasi')).json().location, 'seeded dachas have points');
    const ownView = (await app.inject({ url: `/api/dachas/${d.id}`, headers: host })).json();
    assert.deepEqual(ownView.location, { lat: 41.5512, lng: 70.0211 }, 'the owner sees the exact point');
    assert.equal(d.status, 'review');
    assert.equal(d.host.name, 'Sardor');
    assert.equal((await app.inject('/api/dachas')).json().length, 9, 'not public while in review');

    const guest = await login(app, '906666666', 'Malika');
    const edit = await app.inject({ method: 'PUT', url: `/api/host/listings/${d.id}`, headers: guest, payload: listing([url, url, url]) });
    assert.equal(edit.statusCode, 403);

    const pub = await app.inject({ method: 'PATCH', url: `/api/host/listings/${d.id}/status`, headers: host, payload: { status: 'published' } });
    assert.equal(pub.json().status, 'published');
    assert.equal((await app.inject('/api/dachas')).json().length, 10);

    const blocks = await app.inject({ method: 'PUT', url: `/api/host/listings/${d.id}/blocks`, headers: host, payload: { days: [addDays(fri, 7), '2020-01-01'] } });
    assert.deepEqual(blocks.json(), [addDays(fri, 7)]);
    const onBlock = await app.inject({ method: 'POST', url: '/api/bookings', headers: guest, payload: { dachaId: d.id, checkIn: addDays(fri, 7), checkOut: addDays(fri, 9), guests: 4, usePoints: false, paymentMethod: 'payme' } });
    assert.equal(onBlock.statusCode, 409);

    const own = await app.inject({ method: 'POST', url: '/api/bookings', headers: host, payload: { dachaId: d.id, checkIn: fri, checkOut: sun, guests: 4, usePoints: false, paymentMethod: 'payme' } });
    assert.equal(own.statusCode, 400);

    const ok = await app.inject({ method: 'POST', url: '/api/bookings', headers: guest, payload: { dachaId: d.id, checkIn: fri, checkOut: sun, guests: 4, usePoints: false, paymentMethod: 'payme' } });
    assert.equal(ok.statusCode, 201, ok.body);
    assert.equal(ok.json().subtotal, 5_000_000);
    // Unpaid bookings do not reach the host.
    assert.equal((await app.inject({ url: '/api/host/bookings', headers: host })).json().length, 0);
    await pay(app, ok.json());

    const hb = (await app.inject({ url: '/api/host/bookings', headers: host })).json();
    assert.equal(hb.length, 1);
    assert.equal(hb[0].guestName, 'Malika');
    assert.equal(hb[0].guestPhone, '+998906666666');
    assert.equal(hb[0].arrived, false);

    const notMine = await app.inject({ method: 'POST', url: `/api/host/bookings/${hb[0].booking.id}/arrived`, headers: guest });
    assert.equal(notMine.statusCode, 403);
    // Arrival code: only the guest sees it; the host needs it to get paid.
    assert.equal(hb[0].booking.arrivalCode, undefined, 'the host never sees the code');
    const code = (await app.inject({ url: '/api/bookings', headers: guest })).json().find((x: { id: string }) => x.id === hb[0].booking.id).arrivalCode;
    assert.match(code, /^\d{4}$/);
    const wrong = code === '0000' ? '1111' : '0000';
    const noCode = await app.inject({ method: 'POST', url: `/api/host/bookings/${hb[0].booking.id}/arrived`, headers: host, payload: {} });
    assert.equal(noCode.statusCode, 400);
    const badCode = await app.inject({ method: 'POST', url: `/api/host/bookings/${hb[0].booking.id}/arrived`, headers: host, payload: { code: wrong } });
    assert.equal(badCode.statusCode, 400);
    assert.equal(badCode.json().error, 'wrong_code');
    assert.match(badCode.json().message, /Yana 3 marta/);
    assert.equal((await app.inject({ url: '/api/host/bookings', headers: host })).json()[0].arrived, false, 'a wrong code releases nothing');
    const arrived = await app.inject({ method: 'POST', url: `/api/host/bookings/${hb[0].booking.id}/arrived`, headers: host, payload: { code } });
    assert.equal(arrived.statusCode, 200);
    assert.equal((await app.inject({ url: '/api/bookings', headers: guest })).json().find((x: { id: string }) => x.id === hb[0].booking.id).arrivalCode, undefined);
    // Deferred split: the host's 90% is sent only now.
    const paymentId = new URL(ok.json().checkoutUrl).pathname.split('/').pop();
    const released = payments.released.find((x) => x.paymentId === paymentId)!;
    assert.deepEqual(
      released.parts.map((p) => [p.recipient, p.amount]),
      [['host', 4_500_000], ['platform', 500_000]],
    );
    assert.ok(released.parts[0].hostId);
    const again = await app.inject({ method: 'POST', url: `/api/host/bookings/${hb[0].booking.id}/arrived`, headers: host });
    assert.equal(again.statusCode, 200);
    assert.equal(payments.released.filter((x) => x.paymentId === paymentId).length, 1);
    const acc = (await app.inject({ url: '/api/loyalty', headers: guest })).json();
    assert.equal(acc.balance, 50_000 + 50_000, 'bonus + 1% of 5 000 000');
    assert.equal(acc.pending, 0);
    assert.equal(acc.lifetime, 100_000);
    assert.equal(acc.stays, 1, 'next stay earns 2%');

    // Reviews: only the guest of a completed stay, once.
    const bookingId = hb[0].booking.id;
    const scores = { cleanliness: 5, communication: 4, location: 5, value: 4 };
    const before = await app.inject({ method: 'POST', url: `/api/bookings/${bookingId}/review`, headers: host, payload: { scores, text: 'x' } });
    assert.equal(before.statusCode, 404, 'only the guest can review');
    const bad = await app.inject({ method: 'POST', url: `/api/bookings/${bookingId}/review`, headers: guest, payload: { scores: { ...scores, value: 6 } } });
    assert.equal(bad.statusCode, 400);
    assert.equal((await app.inject({ url: '/api/bookings', headers: guest })).json().find((b: { id: string }) => b.id === bookingId).reviewed, false);
    const rv = await app.inject({ method: 'POST', url: `/api/bookings/${bookingId}/review`, headers: guest, payload: { scores, text: '  Juda toza, egasi yaxshi kutib oldi.  ' } });
    assert.equal(rv.statusCode, 201, rv.body);
    const twice = await app.inject({ method: 'POST', url: `/api/bookings/${bookingId}/review`, headers: guest, payload: { scores } });
    assert.equal(twice.statusCode, 409);
    assert.equal((await app.inject({ url: '/api/bookings', headers: guest })).json().find((b: { id: string }) => b.id === bookingId).reviewed, true);
    const list = (await app.inject(`/api/dachas/${d.id}/reviews`)).json();
    assert.equal(list.length, 1);
    assert.equal(list[0].author, 'Malika');
    assert.equal(list[0].rating, 4.5);
    assert.equal(list[0].text, 'Juda toza, egasi yaxshi kutib oldi.');
    assert.equal(list[0].stayedAt, fri);
    const rated = (await app.inject({ url: `/api/dachas/${d.id}`, headers: host })).json();
    assert.equal(rated.reviewsCount, 1);
    assert.equal(rated.rating, 4.5);
    assert.deepEqual(rated.ratings, scores);

    const del = await app.inject({ method: 'DELETE', url: `/api/host/listings/${d.id}`, headers: host });
    assert.equal(del.statusCode, 200);
    assert.equal((await app.inject({ url: '/api/host/listings', headers: host })).json().length, 0);
    assert.equal((await app.inject('/api/dachas')).json().length, 9);
  });

  it('requires consent: terms at sign-in, the agency offer before the first listing', async () => {
    await app.inject({ method: 'POST', url: '/api/auth/code', payload: { phone: '905555550' } });
    const noTerms = await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { phone: '905555550', code: '1234' } });
    assert.equal(noTerms.statusCode, 400);
    assert.equal(noTerms.json().error, 'terms_required');
    const host = await login(app, '905555550', 'Rustam');
    const [u] = await database.db.select().from(users).where(eq(users.phone, '+998905555550'));
    assert.equal(u.termsVersion, TERMS_VERSION);
    assert.ok(u.termsAcceptedAt);
    assert.equal((await app.inject({ url: '/api/me', headers: host })).json().hostTermsAccepted, false);
    const { acceptOffer: _, ...body } = listing(PH);
    const refused = await app.inject({ method: 'POST', url: '/api/host/listings', headers: host, payload: body });
    assert.equal(refused.json().error, 'offer_required');
    const ok = await app.inject({ method: 'POST', url: '/api/host/listings', headers: host, payload: listing(PH) });
    assert.equal(ok.statusCode, 201, ok.body);
    assert.equal((await app.inject({ url: '/api/me', headers: host })).json().hostTermsAccepted, true);
    // Once accepted, later listings need no flag.
    const again = await app.inject({ method: 'POST', url: '/api/host/listings', headers: host, payload: body });
    assert.equal(again.statusCode, 201, again.body);
  });

  it('cancellation: 100% a week ahead, 50% closer, nothing on the day; host cancels in full', async () => {
    const host = await login(app, '906060606', 'Anvar');
    const d = (await app.inject({ method: 'POST', url: '/api/host/listings', headers: host, payload: { ...listing(PH), weekendPrice: 1_800_000 } })).json();
    await app.inject({ method: 'PATCH', url: `/api/host/listings/${d.id}/status`, headers: host, payload: { status: 'published' } });
    const guest = await login(app, '906060607', 'Zarina');
    const today = todayIso();
    const book = async (from: number, usePoints = false) => {
      const r = await app.inject({
        method: 'POST',
        url: '/api/bookings',
        headers: guest,
        payload: { dachaId: d.id, checkIn: addDays(today, from), checkOut: addDays(today, from + 2), guests: 2, paymentMethod: 'card', usePoints },
      });
      assert.equal(r.statusCode, 201, r.body);
      await pay(app, r.json());
      return r.json();
    };
    const pid = (b: { checkoutUrl: string }) => new URL(b.checkoutUrl).pathname.split('/').pop();
    const cancel = (b: { id: string }) => app.inject({ method: 'POST', url: `/api/bookings/${b.id}/cancel`, headers: guest });

    // 10 days ahead: everything back, nobody is paid, points dropped, nights free again.
    const far = await book(10);
    assert.equal(far.paid, 3_600_000);
    let acc = (await app.inject({ url: '/api/loyalty', headers: guest })).json();
    assert.equal(acc.pending, 36_000);
    const c1 = await cancel(far);
    assert.equal(c1.statusCode, 200, c1.body);
    assert.equal(c1.json().refund, 3_600_000);
    assert.equal(c1.json().booking.status, 'cancelled');
    assert.equal(c1.json().booking.cancelledBy, 'guest');
    assert.deepEqual(payments.refunds.at(-1), { paymentId: pid(far), amount: 3_600_000 });
    assert.equal(payments.released.some((x) => x.paymentId === pid(far)), false);
    acc = (await app.inject({ url: '/api/loyalty', headers: guest })).json();
    assert.equal(acc.pending, 0);
    const [p1] = await database.db.select().from(paymentsTable).where(eq(paymentsTable.id, pid(far)!));
    assert.equal(p1.status, 'refunded');
    await book(10); // the same nights can be booked again
    assert.equal((await cancel(far)).statusCode, 400); // already cancelled

    // 4 days ahead, 50 000 paid from the wallet: half of the card payment and half of
    // the wallet money come back; the host still gets 90% of half the full price.
    const near = await book(4, true);
    assert.equal(near.pointsUsed, 50_000);
    assert.equal(near.paid, 3_550_000);
    const c2 = (await cancel(near)).json();
    assert.equal(c2.refund, 1_775_000);
    const rel = payments.released.find((x) => x.paymentId === pid(near))!;
    assert.deepEqual(rel.parts.map((p) => [p.recipient, p.amount]), [['host', 1_620_000], ['platform', 155_000]]);
    assert.equal((await app.inject({ url: '/api/loyalty', headers: guest })).json().balance, 25_000);
    const [p2] = await database.db.select().from(paymentsTable).where(eq(paymentsTable.id, pid(near)!));
    assert.equal(p2.status, 'partially_refunded');

    // Check-in today: too late for the guest.
    const now = await book(0);
    const late = await cancel(now);
    assert.equal(late.statusCode, 400);

    // The host cancels: full refund whatever the date, reason required.
    const noReason = await app.inject({ method: 'POST', url: `/api/host/bookings/${now.id}/cancel`, headers: host, payload: { reason: '' } });
    assert.equal(noReason.statusCode, 400);
    const other = await app.inject({ method: 'POST', url: `/api/host/bookings/${now.id}/cancel`, headers: guest, payload: { reason: 'Uyda suv yo‘q' } });
    assert.equal(other.statusCode, 403);
    const byHost = await app.inject({ method: 'POST', url: `/api/host/bookings/${now.id}/cancel`, headers: host, payload: { reason: 'Uyda suv quvuri yorildi' } });
    assert.equal(byHost.statusCode, 200, byHost.body);
    assert.equal(byHost.json().refund, 3_600_000);
    const mine = (await app.inject({ url: '/api/bookings', headers: guest })).json();
    const seen = mine.find((b: { id: string }) => b.id === now.id);
    assert.equal(seen.cancelledBy, 'host');
    assert.equal(seen.cancelReason, 'Uyda suv quvuri yorildi');
    assert.equal(payments.released.some((x) => x.paymentId === pid(now)), false);

    // A paid stay is still ahead (booked again for day 10): the listing can be paused, not deleted.
    const del = await app.inject({ method: 'DELETE', url: `/api/host/listings/${d.id}`, headers: host });
    assert.equal(del.statusCode, 409, del.body);
    assert.equal(del.json().error, 'has_paid_bookings');
    const pause = await app.inject({ method: 'PATCH', url: `/api/host/listings/${d.id}/status`, headers: host, payload: { status: 'paused' } });
    assert.equal(pause.statusCode, 200);
    assert.equal((await app.inject({ url: '/api/host/bookings', headers: host })).json().filter((b: { booking: { status: string } }) => b.booking.status === 'pending').length, 1);
  });

  it('host discounts: only the owner sets them, bad ones are refused, bookings pay the discounted price', async () => {
    const host = await login(app, '906060611', 'Nodir');
    const d = (await app.inject({ method: 'POST', url: '/api/host/listings', headers: host, payload: listing(PH) })).json();
    await app.inject({ method: 'PATCH', url: `/api/host/listings/${d.id}/status`, headers: host, payload: { status: 'published' } });
    const day = addDays(fri, 21);
    const url = `/api/host/listings/${d.id}/deals`;

    const tooBig = await app.inject({ method: 'PUT', url, headers: host, payload: { deals: { [day]: 70 } } });
    assert.equal(tooBig.statusCode, 400);
    const other = await login(app, '906060612', 'Begzod');
    assert.equal((await app.inject({ method: 'PUT', url, headers: other, payload: { deals: { [day]: 20 } } })).statusCode, 403);

    const ok = await app.inject({ method: 'PUT', url, headers: host, payload: { deals: { [day]: 20, '2020-01-01': 30 } } });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.deepEqual(ok.json().deals, { [day]: 20 }, 'past days are dropped');
    const pub = (await app.inject('/api/dachas')).json().find((x: { id: string }) => x.id === d.id);
    assert.deepEqual(pub.deals, { [day]: 20 });

    // Friday (discounted) + Saturday (full): both weekend nights.
    const guest = await login(app, '906060613', 'Sevara');
    const r = await app.inject({ method: 'POST', url: '/api/bookings', headers: guest, payload: { dachaId: d.id, checkIn: day, checkOut: addDays(day, 2), guests: 2, paymentMethod: 'card' } });
    assert.equal(r.statusCode, 201, r.body);
    const discounted = Math.round((d.weekendPrice * 80) / 100 / 1000) * 1000;
    assert.equal(r.json().subtotal, discounted + d.weekendPrice);

    // Editing the listing keeps the discounts.
    const edit = await app.inject({ method: 'PUT', url: `/api/host/listings/${d.id}`, headers: host, payload: listing(PH) });
    assert.deepEqual(edit.json().deals, { [day]: 20 });
    const cleared = await app.inject({ method: 'PUT', url, headers: host, payload: { deals: {} } });
    assert.equal(cleared.json().deals, undefined);
  });

  it('prize wheel: one spin per paid booking, items paid back to the host, bonus waits for the stay', async () => {
    const host = await login(app, '906060621', 'Jasur');
    const d = (await app.inject({ method: 'POST', url: '/api/host/listings', headers: host, payload: listing(PH) })).json();
    await app.inject({ method: 'PATCH', url: `/api/host/listings/${d.id}/status`, headers: host, payload: { status: 'published' } });
    const guest = await login(app, '906060622', 'Madina');
    const book = async (from: string) => {
      const r = await app.inject({ method: 'POST', url: '/api/bookings', headers: guest, payload: { dachaId: d.id, checkIn: from, checkOut: addDays(from, 3), guests: 2, paymentMethod: 'card' } });
      assert.equal(r.statusCode, 201, r.body);
      return r.json();
    };
    const spinOf = (id: string, headers = guest) => app.inject({ method: 'POST', url: `/api/bookings/${id}/spin`, headers });

    // Fri + Sat + Sun = 2.5 + 2.5 + 1.8 mln: the booking adds 102 000 to the pool, enough for the cola.
    const b = await book(addDays(fri, 35));
    assert.equal((await spinOf(b.id)).statusCode, 400, 'not before the payment');
    await pay(app, b);
    const mine = (await app.inject({ url: '/api/bookings', headers: guest })).json().find((x: { id: string }) => x.id === b.id);
    assert.equal(mine.canSpin, true);

    wheel = 0.01;
    const s1 = await spinOf(b.id);
    assert.equal(s1.statusCode, 200, s1.body);
    assert.equal(s1.json().prize.id, 'cola');
    assert.equal(s1.json().prize.cost, 100_000);
    wheel = 0.99;
    assert.equal((await spinOf(b.id)).json().prize.id, 'cola', 'a second spin returns the first result');
    const stranger = await login(app, '906060623', 'Begzod');
    assert.equal((await spinOf(b.id, stranger)).statusCode, 403);

    const hb = (await app.inject({ url: '/api/host/bookings', headers: host })).json().find((x: { booking: { id: string } }) => x.booking.id === b.id);
    assert.equal(hb.booking.prize.title, '1 blok kola (12 × 1 l)');
    assert.equal(hb.booking.canSpin, undefined);

    // At check-in the host gets the cola's cost back with the payout.
    const code = (await app.inject({ url: '/api/bookings', headers: guest })).json().find((x: { id: string }) => x.id === b.id).arrivalCode;
    assert.equal((await app.inject({ method: 'POST', url: `/api/host/bookings/${b.id}/arrived`, headers: host, payload: { code } })).statusCode, 200);
    const [p] = await database.db.select().from(paymentsTable).where(eq(paymentsTable.bookingId, b.id));
    const splits = await database.db.select().from(paymentSplits).where(eq(paymentSplits.paymentId, p.id));
    const hostPart = splits.find((x) => x.recipient === 'host')!;
    assert.equal(hostPart.amount, hostPayout(b.subtotal) + 100_000);
    assert.equal(hostPart.status, 'released');
    assert.equal(splits.reduce((s, x) => s + x.amount, 0), p.amount, 'the split still adds up to the payment');
    const [row] = await database.db.select().from(prizeSpins).where(eq(prizeSpins.bookingId, b.id));
    assert.equal(row.status, 'delivered');

    // A bonus is pending until the stay and disappears with a cancelled booking.
    const c = await book(addDays(fri, 42));
    await pay(app, c);
    wheel = 0.5;
    assert.equal((await spinOf(c.id)).json().prize.id, 'p50');
    let acc = (await app.inject({ url: '/api/loyalty', headers: guest })).json();
    assert.ok(acc.history.some((h: { bookingId?: string; kind: string; points: number }) => h.bookingId === c.id && h.kind === 'pending' && h.points === 50_000));
    await app.inject({ method: 'POST', url: `/api/bookings/${c.id}/cancel`, headers: guest });
    acc = (await app.inject({ url: '/api/loyalty', headers: guest })).json();
    assert.equal(acc.history.some((h: { bookingId?: string; kind: string }) => h.bookingId === c.id && h.kind === 'pending'), false);
    const [gone] = await database.db.select().from(prizeSpins).where(eq(prizeSpins.bookingId, c.id));
    assert.equal(gone.status, 'cancelled');
    assert.equal((await spinOf(c.id)).json().prize.status, 'cancelled', 'no new spin for a cancelled booking');
    wheel = 0.5;
  });

  it('arrival code: five wrong codes lock the booking, even the right one is refused after', async () => {
    const host = await login(app, '906060640', 'Rustam');
    const d = (await app.inject({ method: 'POST', url: '/api/host/listings', headers: host, payload: listing(PH) })).json();
    await app.inject({ method: 'PATCH', url: `/api/host/listings/${d.id}/status`, headers: host, payload: { status: 'published' } });
    const guest = await login(app, '906060641', 'Nodira');
    const r = await app.inject({
      method: 'POST', url: '/api/bookings', headers: guest,
      payload: { dachaId: d.id, checkIn: addDays(todayIso(), 20), checkOut: addDays(todayIso(), 22), guests: 2, paymentMethod: 'card', usePoints: false },
    });
    await pay(app, r.json());
    const code = (await app.inject({ url: '/api/bookings', headers: guest })).json()[0].arrivalCode as string;
    const wrong = code === '0000' ? '1111' : '0000';
    const url = `/api/host/bookings/${r.json().id}/arrived`;
    for (let i = 0; i < 5; i++) await app.inject({ method: 'POST', url, headers: host, payload: { code: wrong } });
    const locked = await app.inject({ method: 'POST', url, headers: host, payload: { code } });
    assert.equal(locked.statusCode, 403);
    assert.equal(locked.json().error, 'arrival_locked');
  });

  it('“Muammo bor”: the report freezes the payout until the admin pays the host or refunds the guest', async () => {
    const host = await login(app, '906060650', 'Jasur');
    const d = (await app.inject({ method: 'POST', url: '/api/host/listings', headers: host, payload: listing(PH) })).json();
    await app.inject({ method: 'PATCH', url: `/api/host/listings/${d.id}/status`, headers: host, payload: { status: 'published' } });
    const guest = await login(app, '906060651', 'Sevara');
    // Demo codes never grant admin by phone; promote in the database, then sign in again.
    await login(app, '909999990', 'Admin');
    await database.db.update(users).set({ role: 'admin' }).where(eq(users.phone, '+998909999990'));
    const admin = await login(app, '909999990', 'Admin');
    const book = async (from: number) => {
      const r = await app.inject({
        method: 'POST', url: '/api/bookings', headers: guest,
        payload: { dachaId: d.id, checkIn: addDays(todayIso(), from), checkOut: addDays(todayIso(), from + 2), guests: 2, paymentMethod: 'card', usePoints: false },
      });
      assert.equal(r.statusCode, 201, r.body);
      await pay(app, r.json());
      return r.json() as { id: string; paid: number; checkoutUrl: string };
    };
    const report = (id: string, payload: object) => app.inject({ method: 'POST', url: `/api/bookings/${id}/problem`, headers: guest, payload });
    const pid = (b: { checkoutUrl: string }) => new URL(b.checkoutUrl).pathname.split('/').pop();

    const a = await book(30);
    assert.equal((await report(a.id, { kind: 'extra_money', text: 'qisqa' })).statusCode, 400);
    assert.equal((await report(a.id, { kind: 'nope', text: 'Uy egasi yana 500 ming so‘radi' })).statusCode, 400);
    const ok = await report(a.id, { kind: 'extra_money', text: 'Uy egasi yana 500 ming so‘radi' });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal(ok.json().problem.kind, 'extra_money');
    assert.equal((await report(a.id, { kind: 'other', text: 'Yana bir marta yozyapman' })).statusCode, 409);
    const stranger = await app.inject({ method: 'POST', url: `/api/bookings/${a.id}/problem`, headers: host, payload: { kind: 'other', text: 'Begona odam yozyapti' } });
    assert.equal(stranger.statusCode, 404);

    // The host sees it and cannot release the money, even with the right code.
    const code = (await app.inject({ url: '/api/bookings', headers: guest })).json().find((x: { id: string }) => x.id === a.id).arrivalCode;
    const hb = (await app.inject({ url: '/api/host/bookings', headers: host })).json().find((x: { booking: { id: string } }) => x.booking.id === a.id);
    assert.equal(hb.booking.problem.text, 'Uy egasi yana 500 ming so‘radi');
    const arr = await app.inject({ method: 'POST', url: `/api/host/bookings/${a.id}/arrived`, headers: host, payload: { code } });
    assert.equal(arr.statusCode, 409);
    assert.equal(arr.json().error, 'problem_open');

    // Check-out passes: no automatic payout while the report is open.
    await database.db.update(bookings).set({ checkIn: addDays(todayIso(), -3), checkOut: addDays(todayIso(), -1) }).where(eq(bookings.id, a.id));
    await app.inject({ url: '/api/bookings', headers: guest });
    assert.equal((await app.inject({ url: '/api/bookings', headers: guest })).json().find((x: { id: string }) => x.id === a.id).status, 'pending');
    assert.equal(payments.released.some((x) => x.paymentId === pid(a)), false);

    // Only an admin resolves; a refund returns everything and pays the host nothing.
    const notAdmin = await app.inject({ method: 'POST', url: `/api/admin/bookings/${a.id}/resolve`, headers: host, payload: { decision: 'released', note: 'Hammasi joyida' } });
    assert.equal(notAdmin.statusCode, 403);
    const listed = (await app.inject({ url: '/api/admin/bookings', headers: admin })).json().find((x: { booking: { id: string } }) => x.booking.id === a.id);
    assert.equal(listed.booking.problem.kind, 'extra_money');
    const refund = await app.inject({ method: 'POST', url: `/api/admin/bookings/${a.id}/resolve`, headers: admin, payload: { decision: 'refunded', note: 'Uy egasi qo‘shimcha pul so‘ragani tasdiqlandi' } });
    assert.equal(refund.statusCode, 200, refund.body);
    const seen = (await app.inject({ url: '/api/bookings', headers: guest })).json().find((x: { id: string }) => x.id === a.id);
    assert.equal(seen.status, 'cancelled');
    assert.equal(seen.cancelledBy, 'admin');
    assert.equal(seen.refund, a.paid);
    assert.equal(seen.problem.resolution, 'refunded');
    assert.equal(payments.released.some((x) => x.paymentId === pid(a)), false);
    assert.equal((await app.inject({ method: 'POST', url: `/api/admin/bookings/${a.id}/resolve`, headers: admin, payload: { decision: 'released', note: 'Ikkinchi marta' } })).statusCode, 400);

    // A report that does not hold up: the host is paid as booked.
    const b = await book(40);
    await report(b.id, { kind: 'not_as_listed', text: 'Basseyn iflos, rasmga o‘xshamaydi' });
    const rel = await app.inject({ method: 'POST', url: `/api/admin/bookings/${b.id}/resolve`, headers: admin, payload: { decision: 'released', note: 'Uy egasi video yubordi, basseyn toza' } });
    assert.equal(rel.statusCode, 200, rel.body);
    assert.equal((await app.inject({ url: '/api/bookings', headers: guest })).json().find((x: { id: string }) => x.id === b.id).status, 'completed');
    assert.ok(payments.released.some((x) => x.paymentId === pid(b)));
  });

  it('cancelling an unpaid booking just frees the nights', async () => {
    const guest = await login(app, '906060608', 'Bobur');
    const r = await app.inject({ method: 'POST', url: '/api/bookings', headers: guest, payload: { dachaId: 'zomin-archazor', checkIn: addDays(fri, 42), checkOut: addDays(fri, 44), guests: 2, paymentMethod: 'payme' } });
    const c = await app.inject({ method: 'POST', url: `/api/bookings/${r.json().id}/cancel`, headers: guest });
    assert.equal(c.json().refund, 0);
    const busy = (await app.inject('/api/dachas/busy')).json();
    assert.equal((busy['zomin-archazor'] ?? []).some((x: { from: string }) => x.from === addDays(fri, 42)), false);
  });

  it('keeps favorites per user and drops unknown ids', async () => {
    const auth = await login(app, '901111111', 'Alisher');
    const put = await app.inject({ method: 'PUT', url: '/api/favorites', headers: auth, payload: { ids: ['zomin-archazor', 'nope'] } });
    assert.deepEqual(put.json(), ['zomin-archazor']);
    assert.deepEqual((await app.inject({ url: '/api/favorites', headers: auth })).json(), ['zomin-archazor']);
  });
});

describe('rate limits', () => {
  it('limits code requests per IP', async () => {
    const { app, database } = await start({ demo: true, rateLimit: true });
    const codes = [];
    for (let i = 0; i < 11; i++) {
      codes.push((await app.inject({ method: 'POST', url: '/api/auth/code', payload: { phone: `9080000${String(i).padStart(2, '0')}` } })).statusCode);
    }
    assert.deepEqual(codes.slice(0, 10), Array(10).fill(200));
    const last = await app.inject({ method: 'POST', url: '/api/auth/code', payload: { phone: '908000099' } });
    assert.equal(last.statusCode, 429);
    assert.equal(last.json().error, 'rate_limited');
    assert.equal((await app.inject('/api/health')).statusCode, 200);
    await app.close();
    await database.close();
  });
});

describe('production mode', () => {
  let app: FastifyInstance;
  let database: Database;
  before(async () => ({ app, database } = await start({ demo: false, adminPhones: ['+998909999999'], founderHosts: 0 })));
  after(async () => {
    await app.close();
    await database.close();
  });

  it('sends a random code, hides it, and limits resends', async () => {
    const r = await app.inject({ method: 'POST', url: '/api/auth/code', payload: { phone: '907777777' } });
    assert.equal(r.json().demoCode, undefined);
    assert.equal(sent.at(-1)!.phone, '+998907777777');
    const again = await app.inject({ method: 'POST', url: '/api/auth/code', payload: { phone: '907777777' } });
    assert.equal(again.statusCode, 429);
  });

  it('moderation: admin rejects, host fixes, admin approves, then hides; stats and bookings', async () => {
    const host = await login(app, '908888888', 'Rustam');
    const photo = 'https://example.com/a.jpg';
    const d = (await app.inject({ method: 'POST', url: '/api/host/listings', headers: host, payload: listing([photo, photo, photo]) })).json();
    const self = await app.inject({ method: 'PATCH', url: `/api/host/listings/${d.id}/status`, headers: host, payload: { status: 'published' } });
    assert.equal(self.statusCode, 403);
    assert.equal((await app.inject({ url: '/api/admin/listings', headers: host })).statusCode, 403);

    const admin = await login(app, '909999999', 'Admin');
    const me = (await app.inject({ url: '/api/me', headers: admin })).json();
    assert.equal(me.role, 'admin');
    const queue = (await app.inject({ url: '/api/admin/listings', headers: admin })).json();
    assert.deepEqual(queue.map((x: { dacha: { id: string } }) => x.dacha.id), [d.id]);
    assert.equal(queue[0].ownerName, 'Rustam');
    assert.equal(queue[0].ownerPhone, '+998908888888');

    const short = await app.inject({ method: 'POST', url: `/api/admin/listings/${d.id}/reject`, headers: admin, payload: { reason: 'yo‘q' } });
    assert.equal(short.statusCode, 400);
    const rej = await app.inject({ method: 'POST', url: `/api/admin/listings/${d.id}/reject`, headers: admin, payload: { reason: 'Rasmlar sifatsiz, boshqasini yuklang' } });
    assert.equal(rej.json().status, 'rejected');
    const mine = (await app.inject({ url: '/api/host/listings', headers: host })).json();
    assert.equal(mine[0].rejectReason, 'Rasmlar sifatsiz, boshqasini yuklang');
    const pubRejected = await app.inject({ method: 'PATCH', url: `/api/host/listings/${d.id}/status`, headers: host, payload: { status: 'published' } });
    assert.equal(pubRejected.statusCode, 403);

    const fixed = await app.inject({ method: 'PUT', url: `/api/host/listings/${d.id}`, headers: host, payload: listing([photo, photo, photo]) });
    assert.equal(fixed.json().status, 'review');
    assert.equal(fixed.json().rejectReason, undefined);

    const ok = await app.inject({ method: 'POST', url: `/api/admin/listings/${d.id}/approve`, headers: admin, payload: {} });
    assert.equal(ok.json().status, 'published');
    assert.equal(ok.json().verified, true);
    assert.equal((await app.inject('/api/dachas')).json().length, 10);

    const guest = await login(app, '901212121', 'Laylo');
    const booked = await app.inject({
      method: 'POST',
      url: '/api/bookings',
      headers: guest,
      payload: { dachaId: d.id, checkIn: fri, checkOut: sun, guests: 2, usePoints: false, paymentMethod: 'payme' },
    });
    assert.equal(booked.statusCode, 201);
    await pay(app, booked.json());

    const hide = await app.inject({ method: 'POST', url: `/api/admin/listings/${d.id}/reject`, headers: admin, payload: { reason: 'Shikoyat tushdi, tekshirilmoqda' } });
    assert.equal(hide.json().status, 'rejected');
    assert.equal((await app.inject('/api/dachas')).json().length, 9);

    const stats = (await app.inject({ url: '/api/admin/stats', headers: admin })).json();
    assert.equal(stats.listings.rejected, 1);
    assert.equal(stats.listings.published, 9);
    assert.equal(stats.bookings, 1);
    assert.equal(stats.upcoming, 1);
    assert.equal(stats.turnover, 5_000_000);
    assert.equal(stats.commission, 500_000);
    assert.equal(stats.payoutHeld, 4_500_000);
    assert.equal(stats.payoutReleased, 0);
    const all = (await app.inject({ url: '/api/admin/bookings', headers: admin })).json();
    assert.equal(all[0].guestName, 'Laylo');
    assert.equal(all[0].dachaName, 'Test Ko‘l Dachasi');
    assert.deepEqual(all[0].payout, { amount: 4_500_000, status: 'held' });
    assert.equal((await app.inject({ url: '/api/admin/stats', headers: guest })).statusCode, 403);

    const an = (await app.inject({ url: '/api/admin/analytics?days=30', headers: admin })).json();
    assert.equal(an.days, 30);
    assert.equal(an.series.length, 30);
    assert.equal(an.totals.bookings, 1);
    assert.equal(an.totals.turnover, 5_000_000);
    assert.equal(an.totals.commission, 500_000);
    assert.equal(an.series.at(-1).turnover, 5_000_000);
    assert.equal(an.top[0].name, 'Test Ko‘l Dachasi');
    assert.equal(an.regions[0].bookings, 1);
    assert.equal(an.statuses.pending, 1);
    assert.equal((await app.inject({ url: '/api/admin/analytics?days=365', headers: admin })).json().series.length, 12);
    assert.equal((await app.inject({ url: '/api/admin/analytics?days=13', headers: admin })).statusCode, 400);
    assert.equal((await app.inject({ url: '/api/admin/analytics', headers: guest })).statusCode, 403);
  });

  it('does not allow guests to mark their own arrival', async () => {
    const guest = await login(app, '901010101', 'Kamola');
    const r = await app.inject({ method: 'POST', url: '/api/bookings/00000000-0000-0000-0000-000000000000/demo-arrive', headers: guest });
    assert.equal(r.statusCode, 403);
  });
});

describe('search engines and link previews', () => {
  let app: FastifyInstance;
  let database: Database;
  const indexHtml =
    '<!doctype html><html lang="uz"><head><title>Escape</title><meta name="description" content="Eski" /><meta property="og:title" content="Eski" /><meta property="og:image" content="eski.jpg" /></head><body><app-root></app-root><script src="main-ABCDEFGH.js"></script></body></html>';
  before(async () => ({ app, database } = await start({ demo: true, appUrl: 'https://escape.test', indexHtml })));
  after(async () => {
    await app.close();
    await database.close();
  });

  it('serves robots.txt and a sitemap of published pages', async () => {
    const robots = await app.inject('/api/seo/robots.txt');
    assert.match(robots.body, /Sitemap: https:\/\/escape\.test\/sitemap\.xml/);
    assert.match(robots.body, /Disallow: \/admin/);
    const map = await app.inject('/api/seo/sitemap.xml');
    assert.equal(map.headers['content-type'], 'application/xml; charset=utf-8');
    const list = (await app.inject('/api/dachas')).json();
    assert.equal((map.body.match(/\/dacha\//g) ?? []).length, list.length);
    assert.match(map.body, /<loc>https:\/\/escape\.test\/results\?region=chimyon<\/loc>/);
  });

  it('puts the dacha’s title, preview tags and structured data into the HTML', async () => {
    const d = (await app.inject('/api/dachas')).json()[0];
    const r = await app.inject(`/api/seo/dacha/${d.id}`);
    assert.equal(r.statusCode, 200);
    assert.equal((r.body.match(/<title>/g) ?? []).length, 1);
    assert.ok(r.body.includes(`<meta property="og:url" content="https://escape.test/dacha/${d.id}" />`));
    assert.match(r.body, /<meta property="og:image" content="https:\/\//);
    assert.ok(!r.body.includes('content="Eski"'));
    assert.equal((r.body.match(/property="og:image"/g) ?? []).length, 1);
    assert.ok(r.body.includes('main-ABCDEFGH.js'), 'the app still loads');
    const ld = JSON.parse(r.body.match(/<script type="application\/ld\+json" id="seo-ld">([\s\S]*?)<\/script>/)![1]);
    assert.equal(ld[0]['@type'], 'LodgingBusiness');
    assert.equal(ld[0].makesOffer.priceCurrency, 'UZS');
    assert.equal(ld[0].geo.latitude, d.location.lat, 'the public, rounded point only');
    assert.ok(r.body.includes('<h1>'));
    assert.match(r.body, /<nav><a href="\/home">Dachalar<\/a> › <a href="\/results\?region=/);
    const same = (await app.inject('/api/dachas')).json().filter((x: { region: string; id: string }) => x.region === d.region && x.id !== d.id);
    for (const o of same) assert.ok(r.body.includes(`href="/dacha/${o.id}"`), 'links to the other dachas in the region');
    assert.ok(!r.body.includes(`<li><a href="/dacha/${d.id}"`), 'not to itself');

    const region = await app.inject('/api/seo/region/chimyon');
    assert.equal(region.statusCode, 200);
    assert.match(region.body, /<h1>Chimyondagi dachalar<\/h1>/);
    assert.match(region.body, /<title>Chimyondagi dachalar — \d+ ta e’lon/);
    assert.ok(region.body.includes('<link rel="canonical" href="https://escape.test/results?region=chimyon" />'));
    const rld = JSON.parse(region.body.match(/id="seo-ld">([\s\S]*?)<\/script>/)![1]);
    assert.deepEqual(rld.map((x: { '@type': string }) => x['@type']), ['BreadcrumbList', 'ItemList', 'FAQPage']);
    assert.ok(rld[1].itemListElement.length > 0);
    assert.equal((await app.inject('/api/seo/region/toshkent')).statusCode, 404);
    assert.equal((await app.inject('/api/seo/region/__proto__')).statusCode, 404);

    const missing = await app.inject('/api/seo/dacha/00000000-0000-0000-0000-000000000000');
    assert.equal(missing.statusCode, 404);
    assert.match(missing.body, /noindex/);
    assert.equal((await app.inject('/api/seo/dacha/' + encodeURIComponent('<x>'))).statusCode, 404);
  });
});

describe('“Asoschi uy egasi”', () => {
  let app: FastifyInstance;
  let payments: FakePayments;
  before(async () => ({ app, payments } = await start({ demo: true, founderHosts: 1 })));
  after(async () => app.close());

  it('the first hosts pay 7% for three months; later hosts pay 10%; the rate stays on each booking', async () => {
    const first = await login(app, '907070701', 'Birinchi');
    const second = await login(app, '907070702', 'Ikkinchi');
    const guest = await login(app, '907070703', 'Mehmon');
    assert.deepEqual((await app.inject({ url: '/api/host/terms', headers: first })).json(), { commission: 0.1 });

    const live = async (host: Record<string, string>) => {
      const d = (await app.inject({ method: 'POST', url: '/api/host/listings', headers: host, payload: listing(PH) })).json();
      await app.inject({ method: 'PATCH', url: `/api/host/listings/${d.id}/status`, headers: host, payload: { status: 'published' } });
      return d as { id: string };
    };
    const one = await app.inject({ method: 'POST', url: '/api/host/listings', headers: first, payload: { ...listing(PH), phones: ['901112233', '+998 90 111 22 33'] } });
    assert.equal(one.statusCode, 400, 'the same number twice is one number');
    const nobody = await app.inject({ method: 'POST', url: '/api/host/listings', headers: first, payload: { ...listing(PH), guestTypes: [] } });
    assert.equal(nobody.statusCode, 400, 'a listing takes at least one guest type');
    const a = await live(first);
    const b = await live(second);
    const pub = (await app.inject(`/api/dachas/${a.id}`)).json();
    assert.equal(pub.phones, undefined, 'contact numbers are private');
    assert.ok((await app.inject('/api/dachas')).json().every((d: { phones?: unknown }) => d.phones === undefined));
    assert.deepEqual((await app.inject({ url: `/api/dachas/${a.id}`, headers: first })).json().phones, ['+998901112233', '+998934445566']);
    const t1 = (await app.inject({ url: '/api/host/terms', headers: first })).json();
    assert.equal(t1.commission, 0.07);
    const months = (new Date(t1.founderUntil).getTime() - Date.now()) / (30 * 86_400_000);
    assert.ok(months > 2.9 && months < 3.1, String(months));
    assert.deepEqual((await app.inject({ url: '/api/host/terms', headers: second })).json(), { commission: 0.1 }, 'only one founder slot here');

    assert.deepEqual(pub.guestTypes, ['family', 'mixed'], 'kept in the canonical order');
    assert.equal(pub.houseRules.marriageCert, true);
    const men = await app.inject({
      method: 'POST', url: '/api/bookings', headers: guest,
      payload: { dachaId: a.id, checkIn: addDays(todayIso(), 12), checkOut: addDays(todayIso(), 14), guests: 2, guestType: 'men', paymentMethod: 'card' },
    });
    assert.equal(men.statusCode, 400);
    assert.equal(men.json().error, 'guest_type');
    const book = async (dachaId: string) => {
      const r = await app.inject({
        method: 'POST', url: '/api/bookings', headers: guest,
        payload: { dachaId, checkIn: addDays(todayIso(), 12), checkOut: addDays(todayIso(), 14), guests: 2, guestType: 'family', paymentMethod: 'card', usePoints: false },
      });
      assert.equal(r.statusCode, 201, r.body);
      await pay(app, r.json());
      return r.json() as { id: string; subtotal: number; commission: number; checkoutUrl: string };
    };
    const holiday = addDays(todayIso(), 12);
    const tooCheap = await app.inject({ method: 'PUT', url: `/api/host/listings/${a.id}/prices`, headers: first, payload: { prices: { [holiday]: 50_000 } } });
    assert.equal(tooCheap.statusCode, 400);
    const priced = await app.inject({ method: 'PUT', url: `/api/host/listings/${a.id}/prices`, headers: first, payload: { prices: { [holiday]: 5_000_000 } } });
    assert.equal(priced.statusCode, 200, priced.body);
    assert.deepEqual(priced.json().prices, { [holiday]: 5_000_000 });
    assert.equal((await app.inject({ method: 'PUT', url: `/api/host/listings/${a.id}/prices`, headers: second, payload: { prices: {} } })).statusCode, 403);
    const ba = await book(a.id);
    const next = addDays(todayIso(), 13);
    const nextDay = new Date(next + 'T00:00:00').getDay();
    assert.equal(ba.subtotal, 5_000_000 + (nextDay === 5 || nextDay === 6 ? 2_500_000 : 1_800_000), 'the holiday night costs the special price');
    const bb = await book(b.id);
    assert.equal(ba.commission, 0.07);
    assert.equal((ba as { guestType?: string }).guestType, 'family');
    const hostSees = (await app.inject({ url: '/api/host/bookings', headers: first })).json();
    assert.equal(hostSees.find((x: { booking: { id: string } }) => x.booking.id === ba.id).booking.guestType, 'family');
    const mine = (await app.inject({ url: '/api/bookings', headers: guest })).json();
    assert.deepEqual(mine.find((x: { id: string }) => x.id === ba.id).hostPhones, ['+998901112233', '+998934445566'], 'a paid guest can call the dacha');
    assert.equal(bb.commission, 0.1);

    const arrive = async (host: Record<string, string>, id: string) => {
      const code = (await app.inject({ url: '/api/bookings', headers: guest })).json().find((x: { id: string }) => x.id === id).arrivalCode;
      assert.equal((await app.inject({ method: 'POST', url: `/api/host/bookings/${id}/arrived`, headers: host, payload: { code } })).statusCode, 200);
    };
    await arrive(first, ba.id);
    await arrive(second, bb.id);
    const parts = (bk: { checkoutUrl: string }) =>
      payments.released.find((x) => x.paymentId === new URL(bk.checkoutUrl).pathname.split('/').pop())!.parts.map((p) => [p.recipient, p.amount]);
    assert.deepEqual(parts(ba), [['host', Math.round(ba.subtotal * 0.93)], ['platform', ba.subtotal - Math.round(ba.subtotal * 0.93)]]);
    assert.deepEqual(parts(bb), [['host', Math.round(bb.subtotal * 0.9)], ['platform', bb.subtotal - Math.round(bb.subtotal * 0.9)]]);
  });
});

describe('telegram login', () => {
  const secret = 'tg-hook-secret';
  let app: FastifyInstance;
  let database: Database;
  before(async () => ({ app, database } = await start({ demo: false, founderHosts: 0, telegram: { botToken: 'x', botName: 'escape_test_bot', webhookSecret: secret } }, true)));
  after(async () => {
    await app.close();
    await database.close();
  });
  const hook = (message: object, s = secret) =>
    app.inject({ method: 'POST', url: '/api/telegram/webhook', headers: { 'x-telegram-bot-api-secret-token': s }, payload: { update_id: 1, message } });
  const chat = { id: 777, type: 'private' };
  const from = { id: 777, first_name: 'Dilshod' };

  it('signs in with the contact the guest shares with the bot', async () => {
    assert.deepEqual((await app.inject('/api/auth/options')).json(), { telegram: true });
    assert.equal((await app.inject({ method: 'POST', url: '/api/auth/telegram/start', payload: {} })).statusCode, 400, 'consent first');
    const st = await app.inject({ method: 'POST', url: '/api/auth/telegram/start', payload: { acceptTerms: true } });
    assert.equal(st.statusCode, 200, st.body);
    const { token, link } = st.json();
    assert.equal(link, `https://t.me/escape_test_bot?start=${token}`);
    const poll = () => app.inject({ method: 'POST', url: '/api/auth/telegram/status', payload: { token } });
    assert.deepEqual((await poll()).json(), { pending: true, opened: false });

    assert.equal((await hook({ chat, from, text: `/start ${token}` }, 'wrong')).statusCode, 401);
    assert.equal((await hook({ chat, from, text: `/start ${token}` })).statusCode, 200);
    assert.match(tgSent.at(-1)!.text, /telefon raqamingizni yuboring/);
    assert.deepEqual((await poll()).json(), { pending: true, opened: true });

    // Someone else's contact card does not count.
    await hook({ chat, from, contact: { phone_number: '998905551122', user_id: 999, first_name: 'Boshqa' } });
    assert.equal((await poll()).json().pending, true);
    // A foreign number is refused.
    await hook({ chat, from, contact: { phone_number: '+79001234567', user_id: 777 } });
    assert.match(tgSent.at(-1)!.text, /\+998/);
    assert.equal((await poll()).json().pending, true);

    await hook({ chat, from, contact: { phone_number: '998905551122', user_id: 777, first_name: 'Dilshod' } });
    assert.match(tgSent.at(-1)!.text, /tasdiqlandi/);
    const done = await poll();
    assert.equal(done.statusCode, 200, done.body);
    const res = done.json();
    assert.equal(res.user.phone, '+998905551122');
    assert.equal(res.user.name, 'Dilshod');
    assert.equal(res.needsName, false);
    const me = await app.inject({ url: '/api/me', headers: { authorization: `Bearer ${res.token}` } });
    assert.equal(me.json().phone, '+998905551122');
    const [row] = await database.db.select().from(users).where(eq(users.phone, '+998905551122'));
    assert.equal(row.telegramId, '777');
    assert.equal(row.termsVersion, TERMS_VERSION);
    // The token is single use.
    assert.equal((await poll()).statusCode, 400);
  });

  it('is off without a bot', async () => {
    const { app: plain, database: db2 } = await start({ demo: true });
    assert.deepEqual((await plain.inject('/api/auth/options')).json(), { telegram: false });
    assert.equal((await plain.inject({ method: 'POST', url: '/api/auth/telegram/start', payload: { acceptTerms: true } })).statusCode, 503);
    assert.equal((await plain.inject({ method: 'POST', url: '/api/telegram/webhook', payload: {} })).statusCode, 401);
    await plain.close();
    await db2.close();
  });
});

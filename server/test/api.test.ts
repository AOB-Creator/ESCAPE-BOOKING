import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { nextFriday } from '../../src/app/core/pricing';
import { addDays } from '../../src/app/core/util/format';
import { buildApp } from '../src/app';
import { loadConfig, type Config } from '../src/config';
import { openDatabase, type Database } from '../src/db/client';
import { seed } from '../src/db/seed';
import { FakePayments } from '../src/lib/payments';
import { LocalStorage } from '../src/lib/storage';

const sent: { phone: string; text: string }[] = [];

async function start(overrides: Partial<Config>) {
  const uploadDir = mkdtempSync(join(tmpdir(), 'escape-up-'));
  const config = loadConfig({ pgliteDir: 'memory://', databaseUrl: '', uploadDir, publicUrl: 'http://test', ...overrides });
  const database = await openDatabase(config);
  await seed(database.db);
  const app = await buildApp({
    config,
    db: database.db,
    sms: { send: async (phone, text) => void sent.push({ phone, text }) },
    payments: new FakePayments(),
    storage: new LocalStorage(uploadDir, config.publicUrl),
  });
  return { app, database };
}

async function login(app: FastifyInstance, phone: string, name: string, code?: string) {
  const r1 = await app.inject({ method: 'POST', url: '/api/auth/code', payload: { phone } });
  assert.equal(r1.statusCode, 200, r1.body);
  const smsCode = code ?? r1.json().demoCode ?? sent.at(-1)!.text.match(/\d{4}/)![0];
  const r2 = await app.inject({ method: 'POST', url: '/api/auth/verify', payload: { phone, code: smsCode } });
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
  amenities: ['pool', 'sauna'],
  rules: ['Baland musiqa 23:00 gacha'],
  description: 'Chorvoq suv omboriga 3 daqiqalik yo‘lda, basseyn va sauna bor, katta hovli.',
  photos,
});

const fri = nextFriday();
const sun = addDays(fri, 2);

describe('demo mode', () => {
  let app: FastifyInstance;
  let database: Database;
  before(async () => ({ app, database } = await start({ demo: true })));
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
    assert.equal(acc.balance, 100);
  });

  it('lists seeded dachas without auth, and requires auth for bookings', async () => {
    const list = (await app.inject('/api/dachas')).json();
    assert.equal(list.length, 9);
    assert.equal((await app.inject('/api/bookings')).statusCode, 401);
  });

  it('prices on the server, spends and holds points, and blocks the nights', async () => {
    const auth = await login(app, '901111111', 'Alisher');
    const r = await app.inject({
      method: 'POST',
      url: '/api/bookings',
      headers: auth,
      payload: { dachaId: 'chimyon-tog-dachasi', checkIn: fri, checkOut: sun, guests: 6, usePoints: true, paymentMethod: 'payme' },
    });
    assert.equal(r.statusCode, 201, r.body);
    const b = r.json();
    assert.equal(b.subtotal, 6_000_000); // 2 weekend nights × 3 000 000
    assert.equal(b.pointsUsed, 100);
    assert.equal(b.paid, 5_900_000);
    assert.equal(b.pointsEarned, 295);
    const acc = (await app.inject({ url: '/api/loyalty', headers: auth })).json();
    assert.equal(acc.balance, 0);
    assert.equal(acc.pending, 295);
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

    const created = await app.inject({ method: 'POST', url: '/api/host/listings', headers: host, payload: listing([url, url, url]) });
    assert.equal(created.statusCode, 201, created.body);
    const d = created.json();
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

    const hb = (await app.inject({ url: '/api/host/bookings', headers: host })).json();
    assert.equal(hb.length, 1);
    assert.equal(hb[0].guestName, 'Malika');
    assert.equal(hb[0].guestPhone, '+998906666666');
    assert.equal(hb[0].arrived, false);

    const notMine = await app.inject({ method: 'POST', url: `/api/host/bookings/${hb[0].booking.id}/arrived`, headers: guest });
    assert.equal(notMine.statusCode, 403);
    const arrived = await app.inject({ method: 'POST', url: `/api/host/bookings/${hb[0].booking.id}/arrived`, headers: host });
    assert.equal(arrived.statusCode, 200);
    const acc = (await app.inject({ url: '/api/loyalty', headers: guest })).json();
    assert.equal(acc.balance, 100 + 250);
    assert.equal(acc.pending, 0);
    assert.equal(acc.lifetime, 350);

    const del = await app.inject({ method: 'DELETE', url: `/api/host/listings/${d.id}`, headers: host });
    assert.equal(del.statusCode, 200);
    assert.equal((await app.inject({ url: '/api/host/listings', headers: host })).json().length, 0);
    assert.equal((await app.inject('/api/dachas')).json().length, 9);
  });

  it('keeps favorites per user and drops unknown ids', async () => {
    const auth = await login(app, '901111111', 'Alisher');
    const put = await app.inject({ method: 'PUT', url: '/api/favorites', headers: auth, payload: { ids: ['zomin-archazor', 'nope'] } });
    assert.deepEqual(put.json(), ['zomin-archazor']);
    assert.deepEqual((await app.inject({ url: '/api/favorites', headers: auth })).json(), ['zomin-archazor']);
  });
});

describe('production mode', () => {
  let app: FastifyInstance;
  let database: Database;
  before(async () => ({ app, database } = await start({ demo: false, adminPhones: ['+998909999999'] })));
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
    const all = (await app.inject({ url: '/api/admin/bookings', headers: admin })).json();
    assert.equal(all[0].guestName, 'Laylo');
    assert.equal(all[0].dachaName, 'Test Ko‘l Dachasi');
    assert.equal((await app.inject({ url: '/api/admin/stats', headers: guest })).statusCode, 403);
  });

  it('does not allow guests to mark their own arrival', async () => {
    const guest = await login(app, '901010101', 'Kamola');
    const r = await app.inject({ method: 'POST', url: '/api/bookings/00000000-0000-0000-0000-000000000000/demo-arrive', headers: guest });
    assert.equal(r.statusCode, 403);
  });
});

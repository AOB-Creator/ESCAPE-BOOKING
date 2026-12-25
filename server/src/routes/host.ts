import { GUEST_TYPE_IDS } from '../../../src/app/core/guest-types';
import { MAX_CONTACT_PHONES, MIN_CONTACT_PHONES, cleanPhones } from '../../../src/app/core/contacts';
import { AMENITY_IDS } from '../../../src/app/core/models';
import { HOST_OFFER_VERSION } from '../../../src/app/core/legal';
import { randomUUID } from 'node:crypto';
import { and, asc, eq, gte, inArray, ne, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { Dacha, HostBooking, HostTerms } from '../../../src/app/core/models';
import { todayIso } from '../../../src/app/core/util/format';
import { withPrizes } from '../services/prizes';
import { DEAL_DAYS_AHEAD, DEAL_MAX, DEAL_MIN, SPECIAL_DAYS_AHEAD, SPECIAL_MAX, SPECIAL_MIN, cleanDeals, cleanPrices, commissionFor } from '../../../src/app/core/pricing';
import { blocks, bookings, dachas, users } from '../db/schema';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors';
import { ARRIVAL_CODE_TRIES } from '../../../src/app/core/arrival';
import { toBooking, toDacha, toRow } from '../lib/mappers';
import { cancelBooking, completeBooking, completeFinishedStays, grantFounder } from '../services/bookings';

const AMENITIES = AMENITY_IDS;
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const money = z.number().int().min(0).max(50_000_000);

/** What a host may set. Rating, verification and status are ours. */
export const listingBody = z
  .object({
    name: z.string().trim().min(3).max(60),
    region: z.enum(['chimyon', 'chorvoq', 'bostonliq', 'zomin', 'parkent']),
    village: z.string().trim().min(2).max(40),
    type: z.enum(['dacha', 'kottej', 'villa', 'shale']),
    maxGuests: z.number().int().min(1).max(40),
    bedrooms: z.number().int().min(1).max(15),
    beds: z.number().int().min(1).max(30),
    baths: z.number().int().min(1).max(10),
    areaM2: z.number().int().min(10).max(5000),
    pricePerNight: money.min(100_000),
    weekendPrice: money.min(100_000),
    minNights: z.number().int().min(1).max(14),
    deposit: money,
    checkInTime: time,
    checkOutTime: time,
    amenities: z.array(z.enum(AMENITIES)).max(AMENITIES.length),
    rules: z.array(z.string().trim().min(1).max(120)).max(10),
    description: z.string().trim().min(40).max(800),
    photos: z.array(z.string().url().regex(/^https?:\/\//)).min(3).max(20),
    /** Inside Uzbekistan's bounding box. */
    location: z.object({ lat: z.number().min(37).max(46), lng: z.number().min(55).max(74) }).optional(),
    phones: z
      .array(z.string().max(30))
      .max(MAX_CONTACT_PHONES)
      .transform((list) => cleanPhones(list))
      .refine((list) => list.length >= MIN_CONTACT_PHONES, { message: `Kamida ${MIN_CONTACT_PHONES} ta turli telefon raqamini kiriting` }),
    guestTypes: z
      .array(z.enum(GUEST_TYPE_IDS))
      .min(1, 'Kamida bitta mehmon turini belgilang')
      .transform((list) => GUEST_TYPE_IDS.filter((t) => list.includes(t))),
    houseRules: z.object({ alcohol: z.boolean(), pets: z.boolean(), marriageCert: z.boolean() }),
  })
  .refine((d) => d.weekendPrice >= d.pricePerNight, { message: 'Dam olish kuni narxi ish kuni narxidan kam bo‘lmasin', path: ['weekendPrice'] });

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export async function hostRoutes(app: FastifyInstance) {
  const { db, config, payments } = app.deps;
  app.addHook('preHandler', app.requireUser);

  /** Loads a listing the caller owns. */
  async function own(id: string, userId: string) {
    const [row] = await db.select().from(dachas).where(eq(dachas.id, id));
    if (!row || row.status === 'deleted') throw notFound('E’lon topilmadi');
    if (row.ownerId !== userId) throw forbidden();
    return row;
  }

  app.get('/listings', async (req) => {
    const rows = await db
      .select()
      .from(dachas)
      .where(and(eq(dachas.ownerId, req.session!.userId), ne(dachas.status, 'deleted')))
      .orderBy(asc(dachas.createdAt));
    return rows.map(toDacha);
  });

  app.post('/listings', async (req, reply) => {
    const body = listingBody.parse(req.body);
    let [user] = await db.select().from(users).where(eq(users.id, req.session!.userId));
    // Hosts accept the agency offer (we collect payments on their behalf) before their first listing.
    if (user.hostTermsVersion !== HOST_OFFER_VERSION) {
      const { acceptOffer } = z.object({ acceptOffer: z.boolean().optional() }).parse(req.body);
      if (acceptOffer !== true) throw badRequest('Uy egalari uchun ofertani qabul qiling', 'offer_required');
      [user] = await db
        .update(users)
        .set({ hostTermsAcceptedAt: new Date(), hostTermsVersion: HOST_OFFER_VERSION })
        .where(eq(users.id, user.id))
        .returning();
    }
    const dacha: Dacha = {
      ...body,
      id: 'd_' + randomUUID().slice(0, 12),
      verified: false,
      rating: 0,
      reviewsCount: 0,
      ratings: { communication: 0, cleanliness: 0, location: 0, value: 0 },
      photosTotal: body.photos.length,
      host: { name: user.name || 'Uy egasi', since: new Date().getFullYear(), verified: false, responseMins: 30 },
      ownerId: user.id,
      status: 'review',
    };
    const [row] = await db.insert(dachas).values(toRow(dacha)).returning();
    return reply.status(201).send(toDacha(row));
  });

  app.put<{ Params: { id: string } }>('/listings/:id', async (req) => {
    const prev = toDacha(await own(req.params.id, req.session!.userId));
    const body = listingBody.parse(req.body);
    const next: Dacha = { ...prev, ...body, photosTotal: body.photos.length, rejectReason: undefined };
    const row = toRow(next);
    // A rejected listing goes back to review once the host fixes it.
    const status = prev.status === 'rejected' ? 'review' : undefined;
    const [saved] = await db
      .update(dachas)
      .set({ ...row, id: undefined, ownerId: undefined, status, updatedAt: new Date() })
      .where(eq(dachas.id, prev.id))
      .returning();
    return toDacha(saved);
  });

  app.patch<{ Params: { id: string } }>('/listings/:id/status', async (req) => {
    const { status } = z.object({ status: z.enum(['published', 'paused']) }).parse(req.body);
    const row = await own(req.params.id, req.session!.userId);
    // Going live the first time needs our check; in demo mode hosts approve themselves.
    if (row.status === 'rejected') throw forbidden('E’lon rad etilgan. Tahrirlab, qayta yuboring');
    if (status === 'published' && row.status === 'review' && !config.demo) throw forbidden('E’lon hali tekshiruvda');
    const [saved] = await db.update(dachas).set({ status, updatedAt: new Date() }).where(eq(dachas.id, row.id)).returning();
    if (status === 'published') await grantFounder(db, saved.ownerId, config.founderHosts);
    return toDacha(saved);
  });

  /** The host's fee: standard, or the founder rate and until when. */
  app.get('/terms', async (req): Promise<HostTerms> => {
    const [u] = await db.select({ until: users.founderUntil }).from(users).where(eq(users.id, req.session!.userId));
    const until = u?.until && u.until > new Date() ? u.until.toISOString() : undefined;
    return { commission: commissionFor(until), ...(until ? { founderUntil: until } : {}) };
  });

  app.delete<{ Params: { id: string } }>('/listings/:id', async (req) => {
    const row = await own(req.params.id, req.session!.userId);
    // Guests who already paid must not lose their stay: such a listing can be
    // paused (hidden from search) but not deleted until those stays are over.
    const paid = await db
      .select({ id: bookings.id })
      .from(bookings)
      .where(and(eq(bookings.dachaId, row.id), eq(bookings.status, 'pending'), gte(bookings.checkOut, todayIso())));
    if (paid.length)
      throw conflict(
        `Bu dachada ${paid.length} ta to‘langan bron bor. Mehmonlarni qabul qilganingizdan keyin o‘chira olasiz; hozircha e’lonni to‘xtatib qo‘yishingiz mumkin.`,
        'has_paid_bookings',
      );
    // Soft delete: past bookings still point at it.
    await db.update(dachas).set({ status: 'deleted', updatedAt: new Date() }).where(eq(dachas.id, row.id));
    await db.delete(blocks).where(eq(blocks.dachaId, row.id));
    return { ok: true };
  });

  /** Replaces the listing's discounts: ISO date → percent off. */
  app.put<{ Params: { id: string } }>('/listings/:id/deals', async (req) => {
    const { deals } = z
      .object({ deals: z.record(isoDate, z.number().int().min(DEAL_MIN).max(DEAL_MAX)) })
      .refine((b) => Object.keys(b.deals).length <= DEAL_DAYS_AHEAD + 1, { message: 'Juda ko‘p kun' })
      .parse(req.body);
    const prev = toDacha(await own(req.params.id, req.session!.userId));
    const next: Dacha = { ...prev, deals: cleanDeals(deals) };
    const [saved] = await db
      .update(dachas)
      .set({ content: toRow(next).content, updatedAt: new Date() })
      .where(eq(dachas.id, prev.id))
      .returning();
    return toDacha(saved);
  });

  /** Replaces the listing's special (holiday) prices: ISO date → so‘m per night. */
  app.put<{ Params: { id: string } }>('/listings/:id/prices', async (req) => {
    const { prices } = z
      .object({ prices: z.record(isoDate, z.number().int().min(SPECIAL_MIN).max(SPECIAL_MAX)) })
      .refine((b) => Object.keys(b.prices).length <= SPECIAL_DAYS_AHEAD + 1, { message: 'Juda ko‘p kun' })
      .parse(req.body);
    const prev = toDacha(await own(req.params.id, req.session!.userId));
    const next: Dacha = { ...prev, prices: cleanPrices(prices) };
    const [saved] = await db
      .update(dachas)
      .set({ content: toRow(next).content, updatedAt: new Date() })
      .where(eq(dachas.id, prev.id))
      .returning();
    return toDacha(saved);
  });

  app.get<{ Params: { id: string } }>('/listings/:id/blocks', async (req) => {
    const row = await own(req.params.id, req.session!.userId);
    const rows = await db.select().from(blocks).where(and(eq(blocks.dachaId, row.id), gte(blocks.day, todayIso()))).orderBy(asc(blocks.day));
    return rows.map((r) => r.day);
  });

  app.put<{ Params: { id: string } }>('/listings/:id/blocks', async (req) => {
    const row = await own(req.params.id, req.session!.userId);
    const days = [...new Set(z.object({ days: z.array(isoDate).max(366) }).parse(req.body).days)].filter((d) => d >= todayIso());
    await db.transaction(async (tx) => {
      await tx.delete(blocks).where(eq(blocks.dachaId, row.id));
      if (days.length) await tx.insert(blocks).values(days.map((day) => ({ dachaId: row.id, day })));
    });
    return days.sort();
  });

  app.get('/bookings', async (req) => {
    await completeFinishedStays(db, payments);
    const mine = await db.select({ id: dachas.id }).from(dachas).where(eq(dachas.ownerId, req.session!.userId));
    if (!mine.length) return [];
    const rows = await db
      .select({ b: bookings, name: users.name, phone: users.phone })
      .from(bookings)
      .innerJoin(users, eq(users.id, bookings.userId))
      .where(and(inArray(bookings.dachaId, mine.map((m) => m.id)), inArray(bookings.status, ['pending', 'completed'])))
      .orderBy(asc(bookings.checkIn));
    const withPrize = await withPrizes(db, rows.map((r) => toBooking(r.b)));
    return rows.map<HostBooking>((r, i) => ({
      booking: { ...withPrize[i], canSpin: undefined },
      guestName: r.name || 'Mehmon',
      guestPhone: r.phone,
      arrived: r.b.status === 'completed',
    }));
  });

  /**
   * The host confirms arrival with the code the guest tells them once inside.
   * This is what releases the host's share, so a wrong code never does, and
   * after ARRIVAL_CODE_TRIES wrong codes the booking is locked for support.
   */
  app.post<{ Params: { id: string } }>('/bookings/:id/arrived', async (req) => {
    const { code } = z.object({ code: z.string().trim().max(10).default('') }).parse(req.body ?? {});
    const [b] = await db.select().from(bookings).where(eq(bookings.id, req.params.id));
    if (!b) throw notFound('Bron topilmadi');
    await own(b.dachaId, req.session!.userId);
    if (b.status === 'completed') return { ok: true };
    if (b.status !== 'pending') throw badRequest('Bron faol emas');
    if (b.problemAt && !b.problemResolution)
      throw conflict('Mehmon muammo bildirgan. Escape operatori tekshirmoqda, to‘lov qarordan keyin o‘tadi', 'problem_open');
    if (b.checkIn > todayIso() && !config.demo) throw badRequest('Mehmon hali kelmagan: kelish sanasi ' + b.checkIn);
    if (b.arrivalTries >= ARRIVAL_CODE_TRIES)
      throw forbidden('Kod ko‘p marta noto‘g‘ri kiritildi. Escape operatori bilan bog‘laning', 'arrival_locked');
    if (b.arrivalCode && code !== b.arrivalCode) {
      const [row] = await db
        .update(bookings)
        .set({ arrivalTries: sql`${bookings.arrivalTries} + 1` })
        .where(eq(bookings.id, b.id))
        .returning({ tries: bookings.arrivalTries });
      const left = ARRIVAL_CODE_TRIES - row.tries;
      throw badRequest(
        left > 0 ? `Kod noto‘g‘ri. Yana ${left} marta urinish mumkin` : 'Kod ko‘p marta noto‘g‘ri kiritildi. Escape operatori bilan bog‘laning',
        left > 0 ? 'wrong_code' : 'arrival_locked',
      );
    }
    await completeBooking(db, payments, b.id);
    return { ok: true };
  });

  /** The host cancels a paid booking: the guest gets everything back. */
  app.post<{ Params: { id: string } }>('/bookings/:id/cancel', async (req) => {
    const { reason } = z.object({ reason: z.string().trim().min(5).max(300) }).parse(req.body);
    const [b] = await db.select().from(bookings).where(eq(bookings.id, req.params.id));
    if (!b) throw notFound('Bron topilmadi');
    await own(b.dachaId, req.session!.userId);
    if (b.status !== 'pending') throw badRequest('Faqat oldindagi bronni bekor qilish mumkin');
    return cancelBooking(db, payments, b.id, 'host', reason);
  });
}

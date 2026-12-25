import { GUEST_TYPE_IDS } from '../../../src/app/core/guest-types';
import { and, desc, eq, inArray, ne } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import type { RegionId } from '../../../src/app/core/models';
import { z } from 'zod';
import { PROBLEM_DAYS_AFTER, PROBLEM_KINDS, PROBLEM_TEXT_MIN, type ProblemKind } from '../../../src/app/core/arrival';
import { MAX_REVIEW_TEXT, REVIEW_WINDOW_DAYS, addToAggregate } from '../../../src/app/core/reviews';
import { addDays, todayIso } from '../../../src/app/core/util/format';
import { bookings, dachas, favorites, reviews } from '../db/schema';
import { badRequest, conflict, forbidden, notFound } from '../lib/errors';
import { toBooking } from '../lib/mappers';
import { cancelBooking, checkoutLinks, completeBooking, completeFinishedStays, createBooking } from '../services/bookings';
import { loyaltyAccount } from '../services/loyalty';
import { spin, withPrizes } from '../services/prizes';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const bookingBody = z.object({
  dachaId: z.string().min(1),
  checkIn: isoDate,
  checkOut: isoDate,
  guests: z.number().int().min(1).max(60),
  /** Who is coming; checked against the dacha's guest types. */
  guestType: z.enum(GUEST_TYPE_IDS).optional(),
  /** Pay part of the price from the cashback wallet (up to 5%). */
  usePoints: z.boolean().optional(),
  paymentMethod: z.enum(['payme', 'click', 'uzum', 'card']),
});

const score = z.number().int().min(1).max(5);
const reviewBody = z.object({
  scores: z.object({ cleanliness: score, communication: score, location: score, value: score }),
  text: z.string().trim().max(MAX_REVIEW_TEXT).default(''),
});

const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Signed-in guest: bookings, points, favorites, photo uploads. */
export async function guestRoutes(app: FastifyInstance) {
  const { db, payments, config, storage } = app.deps;
  app.addHook('preHandler', async (req, reply) => {
    await app.requireUser(req, reply);
  });

  app.get('/bookings', async (req) => {
    await completeFinishedStays(db, payments);
    const rows = await db
      .select()
      .from(bookings)
      .where(and(eq(bookings.userId, req.session!.userId), ne(bookings.status, 'expired')))
      .orderBy(desc(bookings.createdAt));
    const links = await checkoutLinks(db, rows.filter((r) => r.status === 'awaiting_payment').map((r) => r.id));
    // Every booked dacha, whatever its status now (the host may have paused or removed it).
    const ids = [...new Set(rows.map((r) => r.dachaId))];
    const booked = ids.length
      ? await db.select({ id: dachas.id, region: dachas.region, content: dachas.content }).from(dachas).where(inArray(dachas.id, ids))
      : [];
    const stays = new Map(
      booked.map((d) => [d.id, { name: d.content.name, photo: d.content.photos[0], village: d.content.village, region: d.region as RegionId }]),
    );
    // Paid bookings get the exact point, for directions.
    const places = new Map(booked.map((d) => [d.id, d.content.location]));
    const phones = new Map(booked.map((d) => [d.id, d.content.phones ?? []]));
    const doneIds = rows.filter((r) => r.status === 'completed').map((r) => r.id);
    const reviewed = new Set(
      doneIds.length ? (await db.select({ id: reviews.bookingId }).from(reviews).where(inArray(reviews.bookingId, doneIds))).map((r) => r.id) : [],
    );
    return withPrizes(db, rows.map((r) => {
      const location = r.status === 'pending' || r.status === 'completed' ? places.get(r.dachaId) : undefined;
      return {
        ...toBooking(r),
        ...(r.status === 'pending' && r.arrivalCode ? { arrivalCode: r.arrivalCode } : {}),
        ...(r.status === 'pending' && phones.get(r.dachaId)?.length ? { hostPhones: phones.get(r.dachaId) } : {}),
        ...(stays.has(r.dachaId) ? { stay: stays.get(r.dachaId) } : {}),
        ...(links.has(r.id) ? { checkoutUrl: links.get(r.id) } : {}),
        ...(location ? { location } : {}),
        ...(r.status === 'completed' ? { reviewed: reviewed.has(r.id) } : {}),
      };
    }));
  });

  /** Prize wheel: one spin per paid booking; the result is drawn here. */
  app.post<{ Params: { id: string } }>('/bookings/:id/spin', async (req) => spin(db, req.session!.userId, req.params.id, app.deps.random));

  app.post('/bookings', async (req, reply) => {
    const booking = await createBooking(db, payments, req.session!.userId, bookingBody.parse(req.body), {
      holdMinutes: config.payments.holdMinutes,
      returnUrl: `${config.appUrl}/bookings`,
    });
    return reply.status(201).send(booking);
  });

  /** The guest cancels: money back by the cancellation policy. */
  app.post<{ Params: { id: string } }>('/bookings/:id/cancel', async (req) => {
    const [b] = await db.select().from(bookings).where(eq(bookings.id, req.params.id));
    if (!b || b.userId !== req.session!.userId) throw notFound('Bron topilmadi');
    return cancelBooking(db, payments, b.id, 'guest');
  });

  /** "Muammo bor": from check-in day until a day after check-out. Freezes the host's payout. */
  app.post<{ Params: { id: string } }>('/bookings/:id/problem', async (req) => {
    const input = z
      .object({ kind: z.enum(Object.keys(PROBLEM_KINDS) as [ProblemKind, ...ProblemKind[]]), text: z.string().trim().min(PROBLEM_TEXT_MIN).max(1000) })
      .parse(req.body);
    const [b] = await db.select().from(bookings).where(eq(bookings.id, req.params.id));
    if (!b || b.userId !== req.session!.userId) throw notFound('Bron topilmadi');
    if (b.status !== 'pending' && b.status !== 'completed') throw badRequest('Bu bron bo‘yicha murojaat qilib bo‘lmaydi');
    const today = todayIso();
    if (!config.demo && b.checkIn > today) throw badRequest('Murojaatni kelish kunidan boshlab yuborish mumkin. Oldinroq bo‘lsa, bronni bekor qiling');
    if (b.checkOut < addDays(today, -PROBLEM_DAYS_AFTER)) throw badRequest('Murojaat muddati o‘tgan');
    if (b.problemAt) throw conflict('Murojaatingiz allaqachon qabul qilingan');
    if (b.status === 'completed') throw badRequest('Uy egasi kelish kodingiz bilan tasdiqlagan. Escape’ga to‘g‘ridan-to‘g‘ri yozing');
    const [saved] = await db
      .update(bookings)
      .set({ problemKind: input.kind, problemText: input.text, problemAt: new Date() })
      .where(eq(bookings.id, b.id))
      .returning();
    return toBooking(saved);
  });

  /** Demo only: the guest marks their own arrival. */
  app.post<{ Params: { id: string } }>('/bookings/:id/demo-arrive', async (req) => {
    if (!config.demo) throw forbidden('Faqat demo rejimda');
    const [b] = await db.select().from(bookings).where(eq(bookings.id, req.params.id));
    if (!b || b.userId !== req.session!.userId) throw notFound('Bron topilmadi');
    await completeBooking(db, payments, b.id);
    return { ok: true };
  });

  /** One review per completed stay, within REVIEW_WINDOW_DAYS of check-out. */
  app.post<{ Params: { id: string } }>('/bookings/:id/review', async (req, reply) => {
    const body = reviewBody.parse(req.body);
    const [b] = await db.select().from(bookings).where(eq(bookings.id, req.params.id));
    if (!b || b.userId !== req.session!.userId) throw notFound('Bron topilmadi');
    if (b.status !== 'completed') throw badRequest('Sharhni dam olib bo‘lgach yozish mumkin', 'not_completed');
    if (addDays(b.checkOut, REVIEW_WINDOW_DAYS) < todayIso()) throw badRequest('Sharh yozish muddati o‘tgan', 'too_late');
    await db.transaction(async (tx) => {
      const [existing] = await tx.select({ id: reviews.id }).from(reviews).where(eq(reviews.bookingId, b.id));
      if (existing) throw conflict('Bu bron uchun sharh yozilgan', 'already_reviewed');
      await tx.insert(reviews).values({ bookingId: b.id, dachaId: b.dachaId, userId: b.userId, text: body.text, ...body.scores });
      const [d] = await tx.select().from(dachas).where(eq(dachas.id, b.dachaId)).for('update');
      await tx
        .update(dachas)
        .set({ content: { ...d.content, ...addToAggregate(d.content, body.scores) } })
        .where(eq(dachas.id, d.id));
    });
    return reply.status(201).send({ ok: true });
  });

  app.get('/loyalty', async (req) => loyaltyAccount(db, req.session!.userId));

  app.get('/favorites', async (req) => {
    const rows = await db.select({ id: favorites.dachaId }).from(favorites).where(eq(favorites.userId, req.session!.userId));
    return rows.map((r) => r.id);
  });

  app.put('/favorites', async (req) => {
    const ids = [...new Set(z.object({ ids: z.array(z.string()).max(200) }).parse(req.body).ids)];
    const userId = req.session!.userId;
    const known = ids.length ? await db.select({ id: dachas.id }).from(dachas).where(inArray(dachas.id, ids)) : [];
    await db.transaction(async (tx) => {
      await tx.delete(favorites).where(eq(favorites.userId, userId));
      if (known.length) await tx.insert(favorites).values(known.map((k) => ({ userId, dachaId: k.id })));
    });
    return known.map((k) => k.id);
  });

  app.post('/uploads', async (req, reply) => {
    const file = await req.file();
    if (!file) throw badRequest('Fayl topilmadi');
    const ext = IMAGE_TYPES[file.mimetype];
    if (!ext) throw badRequest('Faqat JPG, PNG yoki WEBP rasm', 'bad_type');
    const data = await file.toBuffer();
    if (file.file.truncated) throw badRequest('Rasm 5 MB dan katta', 'too_large');
    const url = await storage.save(data, ext);
    return reply.status(201).send({ url });
  });

}

import { desc, eq, inArray } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { bookings, dachas, favorites } from '../db/schema';
import { badRequest, forbidden, notFound } from '../lib/errors';
import { toBooking } from '../lib/mappers';
import { completeBooking, completeFinishedStays, createBooking } from '../services/bookings';
import { loyaltyAccount } from '../services/loyalty';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

const bookingBody = z.object({
  dachaId: z.string().min(1),
  checkIn: isoDate,
  checkOut: isoDate,
  guests: z.number().int().min(1).max(60),
  usePoints: z.boolean(),
  paymentMethod: z.enum(['payme', 'click', 'uzum', 'card']),
});

const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

/** Signed-in guest: bookings, points, favorites, photo uploads. */
export async function guestRoutes(app: FastifyInstance) {
  const { db, payments, config, storage } = app.deps;
  app.addHook('preHandler', async (req, reply) => {
    await app.requireUser(req, reply);
  });

  app.get('/bookings', async (req) => {
    await completeFinishedStays(db);
    const rows = await db.select().from(bookings).where(eq(bookings.userId, req.session!.userId)).orderBy(desc(bookings.createdAt));
    return rows.map(toBooking);
  });

  app.post('/bookings', async (req, reply) => {
    const booking = await createBooking(db, payments, req.session!.userId, bookingBody.parse(req.body));
    return reply.status(201).send(booking);
  });

  /** Demo only: the guest marks their own arrival. */
  app.post<{ Params: { id: string } }>('/bookings/:id/demo-arrive', async (req) => {
    if (!config.demo) throw forbidden('Faqat demo rejimda');
    const [b] = await db.select().from(bookings).where(eq(bookings.id, req.params.id));
    if (!b || b.userId !== req.session!.userId) throw notFound('Bron topilmadi');
    await completeBooking(db, b.id);
    return { ok: true };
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

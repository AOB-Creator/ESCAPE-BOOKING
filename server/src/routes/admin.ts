import { prizeStats } from '../services/prizes';
import { and, asc, count, desc, eq, gte, inArray, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AdminAnalytics, AdminBooking, AdminListing, AdminStats, BookingStatus, ListingStatus, PaymentMethod } from '../../../src/app/core/models';
import { ANALYTICS_PERIODS, buildAnalytics } from '../../../src/app/core/analytics';
import { addDays, todayIso } from '../../../src/app/core/util/format';
import { bookings, dachas, paymentSplits, payments, users } from '../db/schema';
import { badRequest, notFound } from '../lib/errors';
import { toBooking, toDacha } from '../lib/mappers';
import { cancelBooking, completeBooking, grantFounder } from '../services/bookings';

const STATUSES = ['review', 'published', 'paused', 'rejected'] as const;
/** Bookings that were paid for. */
const PAID = ['pending', 'completed'];

/** Moderation and overview for our team (users listed in ADMIN_PHONES). */
export async function adminRoutes(app: FastifyInstance) {
  const { db } = app.deps;
  app.addHook('preHandler', app.requireAdmin);

  async function find(id: string) {
    const [row] = await db.select().from(dachas).where(eq(dachas.id, id));
    if (!row || row.status === 'deleted') throw notFound('E’lon topilmadi');
    return row;
  }

  app.get('/stats', async (): Promise<AdminStats> => {
    const [u] = await db.select({ n: count() }).from(users);
    const byStatus = await db.select({ status: dachas.status, n: count() }).from(dachas).groupBy(dachas.status);
    const [b] = await db
      .select({
        n: count(),
        turnover: sql<string>`coalesce(sum(${bookings.subtotal}), 0)`,
        fee: sql<string>`coalesce(sum(round(${bookings.subtotal}::numeric * ${bookings.commissionBp} / 10000)), 0)`,
        upcoming: sql<string>`count(*) filter (where ${bookings.status} = 'pending' and ${bookings.checkOut} > ${todayIso()})`,
      })
      .from(bookings)
      .where(inArray(bookings.status, PAID));
    const splits = await db
      .select({ status: paymentSplits.status, total: sql<string>`coalesce(sum(${paymentSplits.amount}), 0)` })
      .from(paymentSplits)
      .where(eq(paymentSplits.recipient, 'host'))
      .groupBy(paymentSplits.status);
    const split = (s: string) => Number(splits.find((r) => r.status === s)?.total ?? 0);
    const listings = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<ListingStatus, number>;
    for (const r of byStatus) if (r.status in listings) listings[r.status as ListingStatus] = Number(r.n);
    const turnover = Number(b.turnover);
    return {
      users: Number(u.n),
      listings,
      bookings: Number(b.n),
      upcoming: Number(b.upcoming),
      turnover,
      commission: Number(b.fee),
      payoutHeld: split('held'),
      payoutReleased: split('released'),
      prizes: await prizeStats(db),
    };
  });

  app.get<{ Querystring: { status?: string } }>('/listings', async (req): Promise<AdminListing[]> => {
    const status = z.enum(STATUSES).default('review').parse(req.query.status);
    const rows = await db
      .select({ d: dachas, name: users.name, phone: users.phone })
      .from(dachas)
      .leftJoin(users, eq(users.id, dachas.ownerId))
      .where(eq(dachas.status, status))
      .orderBy(status === 'review' ? asc(dachas.updatedAt) : desc(dachas.updatedAt));
    return rows.map((r) => ({
      dacha: toDacha(r.d),
      ownerName: r.name || r.d.content.host.name,
      ownerPhone: r.phone ?? '',
    }));
  });

  app.post<{ Params: { id: string } }>('/listings/:id/approve', async (req) => {
    const { verified } = z.object({ verified: z.boolean().default(true) }).parse(req.body ?? {});
    const row = await find(req.params.id);
    const { rejectReason: _, ...rest } = row.content;
    const content = { ...rest, verified, host: { ...rest.host, verified } };
    const [saved] = await db.update(dachas).set({ status: 'published', content, updatedAt: new Date() }).where(eq(dachas.id, row.id)).returning();
    await grantFounder(db, saved.ownerId, app.deps.config.founderHosts);
    return toDacha(saved);
  });

  /** Rejects a listing in review, or takes a live one down. The host sees the reason. */
  app.post<{ Params: { id: string } }>('/listings/:id/reject', async (req) => {
    const { reason } = z.object({ reason: z.string().trim().min(5).max(300) }).parse(req.body);
    const row = await find(req.params.id);
    if (row.status === 'rejected') throw badRequest('E’lon allaqachon rad etilgan');
    const content = { ...row.content, rejectReason: reason };
    const [saved] = await db.update(dachas).set({ status: 'rejected', content, updatedAt: new Date() }).where(eq(dachas.id, row.id)).returning();
    return toDacha(saved);
  });

  app.get('/bookings', async (): Promise<AdminBooking[]> => {
    const rows = await db
      .select({ b: bookings, guestName: users.name, guestPhone: users.phone, dacha: dachas.content })
      .from(bookings)
      .innerJoin(users, eq(users.id, bookings.userId))
      .innerJoin(dachas, eq(dachas.id, bookings.dachaId))
      .where(inArray(bookings.status, PAID))
      .orderBy(desc(bookings.createdAt))
      .limit(200);
    const hostSplits = rows.length
      ? await db
          .select({ bookingId: payments.bookingId, s: paymentSplits })
          .from(paymentSplits)
          .innerJoin(payments, eq(payments.id, paymentSplits.paymentId))
          .where(and(eq(paymentSplits.recipient, 'host'), inArray(payments.bookingId, rows.map((r) => r.b.id))))
      : [];
    const byBooking = new Map(hostSplits.map((h) => [h.bookingId, h.s]));
    return rows.map((r) => {
      const s = byBooking.get(r.b.id);
      return {
        booking: toBooking(r.b),
        dachaName: r.dacha.name,
        guestName: r.guestName || 'Mehmon',
        guestPhone: r.guestPhone,
        ...(r.dacha.phones?.length ? { hostPhones: r.dacha.phones } : {}),
        ...(s && s.status !== 'cancelled'
          ? { payout: { amount: s.amount, status: s.status as 'held' | 'released', ...(s.error ? { error: s.error } : {}) } }
          : {}),
      };
    });
  });

  /** Decides a guest's "Muammo bor": pay the host as booked, or refund the guest in full. */
  app.post<{ Params: { id: string } }>('/bookings/:id/resolve', async (req) => {
    const { decision, note } = z
      .object({ decision: z.enum(['released', 'refunded']), note: z.string().trim().min(5).max(300) })
      .parse(req.body);
    const [b] = await db.select().from(bookings).where(eq(bookings.id, req.params.id));
    if (!b) throw notFound('Bron topilmadi');
    if (!b.problemAt || b.problemResolution) throw badRequest('Ochiq murojaat yo‘q');
    if (b.status !== 'pending') throw badRequest('Bron faol emas');
    await db.update(bookings).set({ problemResolution: decision }).where(eq(bookings.id, b.id));
    if (decision === 'refunded') await cancelBooking(db, app.deps.payments, b.id, 'admin', note);
    else await completeBooking(db, app.deps.payments, b.id);
    return { ok: true };
  });

  /** Sales report: the chosen period and the one before it, by the day bookings were placed. */
  app.get<{ Querystring: { days?: string } }>('/analytics', async (req): Promise<AdminAnalytics> => {
    const days = z.coerce
      .number()
      .int()
      .refine((n) => (ANALYTICS_PERIODS as readonly number[]).includes(n))
      .default(30)
      .parse(req.query.days);
    const today = todayIso();
    const since = new Date(addDays(today, -(days * 2 + 31)) + 'T00:00:00Z');
    const rows = await db
      .select({ b: bookings, name: sql<string>`${dachas.content}->>'name'`, region: dachas.region })
      .from(bookings)
      .innerJoin(dachas, eq(dachas.id, bookings.dachaId))
      .where(gte(bookings.createdAt, since));
    const joined = await db.select({ c: users.createdAt }).from(users).where(gte(users.createdAt, since));
    return buildAnalytics({
      bookings: rows.map((r) => ({
        userId: r.b.userId,
        dachaId: r.b.dachaId,
        dachaName: r.name,
        region: r.region,
        checkIn: r.b.checkIn,
        nights: r.b.nights,
        subtotal: r.b.subtotal,
        status: r.b.status as BookingStatus,
        paymentMethod: r.b.paymentMethod as PaymentMethod,
        createdAt: r.b.createdAt.toISOString(),
      })),
      userCreated: joined.map((u) => u.c.toISOString()),
      days,
      today,
    });
  });
}

import { asc, count, desc, eq, ne, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import type { AdminBooking, AdminListing, AdminStats, ListingStatus } from '../../../src/app/core/models';
import { COMMISSION } from '../../../src/app/core/pricing';
import { todayIso } from '../../../src/app/core/util/format';
import { bookings, dachas, users } from '../db/schema';
import { badRequest, notFound } from '../lib/errors';
import { toBooking, toDacha } from '../lib/mappers';

const STATUSES = ['review', 'published', 'paused', 'rejected'] as const;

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
        upcoming: sql<string>`count(*) filter (where ${bookings.status} = 'pending' and ${bookings.checkOut} > ${todayIso()})`,
      })
      .from(bookings)
      .where(ne(bookings.status, 'cancelled'));
    const listings = Object.fromEntries(STATUSES.map((s) => [s, 0])) as Record<ListingStatus, number>;
    for (const r of byStatus) if (r.status in listings) listings[r.status as ListingStatus] = Number(r.n);
    const turnover = Number(b.turnover);
    return {
      users: Number(u.n),
      listings,
      bookings: Number(b.n),
      upcoming: Number(b.upcoming),
      turnover,
      commission: Math.round(turnover * COMMISSION),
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
      .where(ne(bookings.status, 'cancelled'))
      .orderBy(desc(bookings.createdAt))
      .limit(200);
    return rows.map((r) => ({
      booking: toBooking(r.b),
      dachaName: r.dacha.name,
      guestName: r.guestName || 'Mehmon',
      guestPhone: r.guestPhone,
    }));
  });
}

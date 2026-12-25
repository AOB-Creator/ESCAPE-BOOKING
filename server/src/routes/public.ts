import { and, desc, eq, or } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { average } from '../../../src/app/core/reviews';
import type { Review } from '../../../src/app/core/models';
import { bookings, dachas, reviews, users } from '../db/schema';
import { notFound } from '../lib/errors';
import { fuzzPoint } from '../../../src/app/core/geo';
import type { Dacha } from '../../../src/app/core/models';
import { toDacha } from '../lib/mappers';

/** Guests who have not booked see an approximate point (see fuzzPoint). */
/** Guests see an approximate point and no contact numbers. */
const forPublic = ({ phones: _, ...d }: Dacha): Dacha => (d.location ? { ...d, location: fuzzPoint(d.id, d.location) } : d);
import { busyMap } from '../services/bookings';

export async function publicRoutes(app: FastifyInstance) {
  const { db } = app.deps;

  app.get('/dachas', async () => {
    const rows = await db.select().from(dachas).where(eq(dachas.status, 'published')).orderBy(dachas.createdAt);
    return rows.map((r) => forPublic(toDacha(r)));
  });

  app.get('/dachas/busy', async () => busyMap(db));

  /** Latest reviews of a dacha, author's first name only. */
  app.get<{ Params: { id: string } }>('/dachas/:id/reviews', async (req): Promise<Review[]> => {
    const rows = await db
      .select({ r: reviews, name: users.name, stayedAt: bookings.checkIn })
      .from(reviews)
      .innerJoin(users, eq(users.id, reviews.userId))
      .innerJoin(bookings, eq(bookings.id, reviews.bookingId))
      .where(eq(reviews.dachaId, req.params.id))
      .orderBy(desc(reviews.createdAt))
      .limit(30);
    return rows.map(({ r, name, stayedAt }) => {
      const scores = { cleanliness: r.cleanliness, communication: r.communication, location: r.location, value: r.value };
      return {
        id: r.id,
        author: name.trim().split(/\s+/)[0] || 'Mehmon',
        scores,
        rating: Math.round(average(scores) * 10) / 10,
        text: r.text,
        stayedAt,
        createdAt: r.createdAt.toISOString(),
      };
    });
  });

  app.get<{ Params: { id: string } }>('/dachas/:id', async (req) => {
    const me = req.session?.userId;
    const [row] = await db
      .select()
      .from(dachas)
      .where(and(eq(dachas.id, req.params.id), me ? or(eq(dachas.status, 'published'), eq(dachas.ownerId, me)) : eq(dachas.status, 'published')));
    if (!row || row.status === 'deleted') throw notFound('Dacha topilmadi');
    // The owner sees their own exact point.
    return row.ownerId && row.ownerId === me ? toDacha(row) : forPublic(toDacha(row));
  });
}

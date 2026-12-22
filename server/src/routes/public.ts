import { and, eq, or } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { dachas } from '../db/schema';
import { notFound } from '../lib/errors';
import { toDacha } from '../lib/mappers';
import { busyMap } from '../services/bookings';

export async function publicRoutes(app: FastifyInstance) {
  const { db } = app.deps;

  app.get('/dachas', async () => {
    const rows = await db.select().from(dachas).where(eq(dachas.status, 'published')).orderBy(dachas.createdAt);
    return rows.map(toDacha);
  });

  app.get('/dachas/busy', async () => busyMap(db));

  app.get<{ Params: { id: string } }>('/dachas/:id', async (req) => {
    const me = req.session?.userId;
    const [row] = await db
      .select()
      .from(dachas)
      .where(and(eq(dachas.id, req.params.id), me ? or(eq(dachas.status, 'published'), eq(dachas.ownerId, me)) : eq(dachas.status, 'published')));
    if (!row || row.status === 'deleted') throw notFound('Dacha topilmadi');
    return toDacha(row);
  });
}

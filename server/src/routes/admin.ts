import { asc, eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { dachas } from '../db/schema';
import { notFound } from '../lib/errors';
import { toDacha } from '../lib/mappers';

/** Moderation for our team (users listed in ADMIN_PHONES). */
export async function adminRoutes(app: FastifyInstance) {
  const { db } = app.deps;
  app.addHook('preHandler', app.requireAdmin);

  app.get<{ Querystring: { status?: string } }>('/listings', async (req) => {
    const status = z.enum(['review', 'published', 'paused']).default('review').parse(req.query.status);
    const rows = await db.select().from(dachas).where(eq(dachas.status, status)).orderBy(asc(dachas.createdAt));
    return rows.map(toDacha);
  });

  app.post<{ Params: { id: string } }>('/listings/:id/approve', async (req) => {
    const { verified } = z.object({ verified: z.boolean().default(true) }).parse(req.body ?? {});
    const [row] = await db.select().from(dachas).where(eq(dachas.id, req.params.id));
    if (!row || row.status === 'deleted') throw notFound('E’lon topilmadi');
    const content = { ...row.content, verified, host: { ...row.content.host, verified } };
    const [saved] = await db.update(dachas).set({ status: 'published', content, updatedAt: new Date() }).where(eq(dachas.id, row.id)).returning();
    return toDacha(saved);
  });
}

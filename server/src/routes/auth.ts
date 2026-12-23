import { TERMS_VERSION } from '../../../src/app/core/legal';
import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { otpCodes, users } from '../db/schema';
import { hashCode, newCode, normalizePhone, sameHash, signToken } from '../lib/auth';
import { ApiError, badRequest, notFound } from '../lib/errors';
import { toUser } from '../lib/mappers';
import { addWelcomeBonus } from '../services/loyalty';

const CODE_TTL_MS = 5 * 60_000;
const RESEND_MS = 60_000;
const MAX_ATTEMPTS = 5;

export async function authRoutes(app: FastifyInstance) {
  const { db, config, sms } = app.deps;

  // Per IP, on top of the per-phone resend limit: stops SMS pumping across many numbers.
  app.post('/auth/code', { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } }, async (req) => {
    const phone = normalizePhone(z.object({ phone: z.string() }).parse(req.body).phone);
    const [prev] = await db.select().from(otpCodes).where(eq(otpCodes.phone, phone));
    if (prev && !config.demo && Date.now() - prev.sentAt.getTime() < RESEND_MS) {
      throw new ApiError(429, 'Kodni qayta yuborish uchun bir daqiqa kuting', 'too_soon');
    }
    const code = newCode(config.demo);
    const row = { phone, codeHash: hashCode(phone, code, config.jwtSecret), expiresAt: new Date(Date.now() + CODE_TTL_MS), attempts: 0, sentAt: new Date() };
    await db.insert(otpCodes).values(row).onConflictDoUpdate({ target: otpCodes.phone, set: row });
    await sms.send(phone, `Escape: tasdiqlash kodi ${code}. Kodni hech kimga bermang.`);
    return { sent: true, ...(config.demo ? { demoCode: code } : {}) };
  });

  app.post('/auth/verify', { config: { rateLimit: { max: 30, timeWindow: '15 minutes' } } }, async (req) => {
    const body = z
      .object({ phone: z.string(), code: z.string().regex(/^\d{4}$/), acceptTerms: z.boolean().optional() })
      .parse(req.body);
    const phone = normalizePhone(body.phone);
    const [otp] = await db.select().from(otpCodes).where(eq(otpCodes.phone, phone));
    if (!otp || otp.expiresAt < new Date()) throw badRequest('Kod eskirgan. Yangi kod oling', 'code_expired');
    if (otp.attempts >= MAX_ATTEMPTS) throw new ApiError(429, 'Urinishlar tugadi. Yangi kod oling', 'too_many_attempts');
    if (!sameHash(otp.codeHash, hashCode(phone, body.code, config.jwtSecret))) {
      await db.update(otpCodes).set({ attempts: otp.attempts + 1 }).where(eq(otpCodes.phone, phone));
      throw badRequest('Kod noto‘g‘ri', 'wrong_code');
    }
    // Consent to the terms and to processing personal data is required, and recorded with its version.
    if (body.acceptTerms !== true) throw badRequest('Foydalanish shartlari va maxfiylik siyosatiga rozilik bering', 'terms_required');
    await db.delete(otpCodes).where(eq(otpCodes.phone, phone));

    // With demo codes anyone could sign in as an admin's phone, so admins need real SMS.
    const role = !config.demo && config.adminPhones.includes(phone) ? 'admin' : undefined;
    let [user] = await db.select().from(users).where(eq(users.phone, phone));
    const isNew = !user;
    const consent = { termsAcceptedAt: new Date(), termsVersion: TERMS_VERSION };
    if (!user) {
      [user] = await db.insert(users).values({ phone, role: role ?? 'guest', ...consent }).returning();
      await addWelcomeBonus(db, user.id);
    } else {
      [user] = await db
        .update(users)
        .set({ ...consent, ...(role && user.role !== role ? { role } : {}) })
        .where(eq(users.id, user.id))
        .returning();
    }
    const token = await signToken({ sub: user.id, role: user.role }, config.jwtSecret);
    return { token, user: toUser(user), needsName: isNew || !user.name };
  });

  app.get('/me', { preHandler: app.requireUser }, async (req) => {
    const [user] = await db.select().from(users).where(eq(users.id, req.session!.userId));
    if (!user) throw notFound('Foydalanuvchi topilmadi');
    return toUser(user);
  });

  app.patch('/me', { preHandler: app.requireUser }, async (req) => {
    const { name } = z.object({ name: z.string().trim().min(2).max(40) }).parse(req.body);
    const [user] = await db.update(users).set({ name }).where(eq(users.id, req.session!.userId)).returning();
    return toUser(user);
  });
}

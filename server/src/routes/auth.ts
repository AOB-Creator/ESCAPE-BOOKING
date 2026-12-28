import { TERMS_VERSION } from '../../../src/app/core/legal';
import { and, desc, eq, gt, isNull, lt } from 'drizzle-orm';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { otpCodes, tgLogins, users } from '../db/schema';
import { hashCode, newCode, normalizePhone, sameHash, signToken } from '../lib/auth';
import { ApiError, badRequest, notFound } from '../lib/errors';
import { toUser } from '../lib/mappers';
import { addWelcomeBonus } from '../services/loyalty';
import type { ReplyMarkup } from '../lib/telegram';

const CODE_TTL_MS = 5 * 60_000;
const RESEND_MS = 60_000;
const MAX_ATTEMPTS = 5;
const TG_TTL_MS = 10 * 60_000;
const TOKEN_RE = /^[A-Za-z0-9_-]{32}$/;
const SHARE_KEYBOARD: ReplyMarkup = {
  keyboard: [[{ text: '📱 Raqamni yuborish', request_contact: true }]],
  resize_keyboard: true,
  one_time_keyboard: true,
};

/** The part of a Telegram update the login bot reads. */
interface TgUpdate {
  message?: {
    chat?: { id: number; type: string };
    from?: { id: number; first_name?: string };
    text?: string;
    contact?: { phone_number: string; user_id?: number; first_name?: string };
  };
}

const tokenHash = (token: string) => createHash('sha256').update(token).digest('hex');

function sameSecret(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export async function authRoutes(app: FastifyInstance) {
  const { db, config, sms, telegram } = app.deps;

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
    return signIn(phone);
  });

  /** Signs in (creating the account on first login) a phone that has just been proven. */
  async function signIn(phone: string, via: { telegramId?: string; name?: string } = {}) {
    // With demo codes anyone could sign in as an admin's phone, so admins need real SMS or Telegram.
    const role = !config.demo && config.adminPhones.includes(phone) ? 'admin' : undefined;
    let [user] = await db.select().from(users).where(eq(users.phone, phone));
    const consent = { termsAcceptedAt: new Date(), termsVersion: TERMS_VERSION };
    const tg = via.telegramId ? { telegramId: via.telegramId } : {};
    if (!user) {
      [user] = await db.insert(users).values({ phone, role: role ?? 'guest', name: via.name ?? '', ...consent, ...tg }).returning();
      await addWelcomeBonus(db, user.id);
    } else {
      [user] = await db
        .update(users)
        .set({ ...consent, ...tg, ...(!user.name && via.name ? { name: via.name } : {}), ...(role && user.role !== role ? { role } : {}) })
        .where(eq(users.id, user.id))
        .returning();
    }
    const token = await signToken({ sub: user.id, role: user.role }, config.jwtSecret);
    return { token, user: toUser(user), needsName: !user.name };
  }

  /** Which sign-in ways the site can offer. */
  app.get('/auth/options', async () => ({ telegram: !!telegram }));

  // Telegram login: the site opens t.me/<bot>?start=<token>, the guest shares their contact
  // with the bot, and the site polls the token until the bot has seen that contact.
  app.post('/auth/telegram/start', { config: { rateLimit: { max: 10, timeWindow: '15 minutes' } } }, async (req) => {
    if (!telegram) throw new ApiError(503, 'Telegram orqali kirish hozircha yoqilmagan', 'telegram_off');
    const { acceptTerms } = z.object({ acceptTerms: z.boolean().optional() }).parse(req.body ?? {});
    if (acceptTerms !== true) throw badRequest('Foydalanish shartlari va maxfiylik siyosatiga rozilik bering', 'terms_required');
    await db.delete(tgLogins).where(lt(tgLogins.expiresAt, new Date()));
    const token = randomBytes(24).toString('base64url');
    const expiresAt = new Date(Date.now() + TG_TTL_MS);
    await db.insert(tgLogins).values({ tokenHash: tokenHash(token), expiresAt });
    return { token, link: `https://t.me/${telegram.username}?start=${token}`, expiresAt: expiresAt.toISOString() };
  });

  app.post('/auth/telegram/status', { config: { rateLimit: { max: 400, timeWindow: '15 minutes' } } }, async (req) => {
    const { token } = z.object({ token: z.string().regex(TOKEN_RE) }).parse(req.body);
    const hash = tokenHash(token);
    const [row] = await db.select().from(tgLogins).where(eq(tgLogins.tokenHash, hash));
    if (!row || row.expiresAt < new Date()) throw badRequest('Vaqt tugadi. Qaytadan urinib ko‘ring', 'tg_expired');
    if (!row.phone) return { pending: true, opened: !!row.chatId };
    await db.delete(tgLogins).where(eq(tgLogins.tokenHash, hash));
    return signIn(row.phone, { telegramId: row.chatId ?? undefined, name: row.firstName ?? undefined });
  });

  app.post('/telegram/webhook', async (req, reply) => {
    const secret = String(req.headers['x-telegram-bot-api-secret-token'] ?? '');
    if (!telegram || !sameSecret(secret, config.telegram.webhookSecret)) return reply.code(401).send({ error: 'unauthorized' });
    const msg = (req.body as TgUpdate | undefined)?.message;
    if (!msg?.from || msg.chat?.type !== 'private') return { ok: true };
    const chatId = msg.chat.id;
    const text = msg.text?.trim() ?? '';

    if (text.startsWith('/start')) {
      const token = text.slice(6).trim();
      const [row] = TOKEN_RE.test(token) ? await db.select().from(tgLogins).where(eq(tgLogins.tokenHash, tokenHash(token))) : [];
      if (!row || row.expiresAt < new Date() || row.phone) {
        await telegram.send(chatId, 'Salom! Escape saytiga kirish uchun saytdagi “Telegram orqali kirish” tugmasini bosing.', { remove_keyboard: true });
        return { ok: true };
      }
      await db.update(tgLogins).set({ chatId: String(chatId) }).where(eq(tgLogins.tokenHash, row.tokenHash));
      await telegram.send(chatId, 'Escape’ga kirish uchun pastdagi tugmani bosib, telefon raqamingizni yuboring.', SHARE_KEYBOARD);
      return { ok: true };
    }

    if (msg.contact) {
      // Only the sender's own contact proves the number; a forwarded card does not.
      if (msg.contact.user_id !== msg.from.id) {
        await telegram.send(chatId, 'Iltimos, o‘zingizning raqamingizni pastdagi tugma orqali yuboring.', SHARE_KEYBOARD);
        return { ok: true };
      }
      let phone: string;
      try {
        phone = normalizePhone(msg.contact.phone_number);
      } catch {
        await telegram.send(chatId, 'Hozircha faqat O‘zbekiston raqamlari (+998) bilan kirish mumkin.', { remove_keyboard: true });
        return { ok: true };
      }
      const [row] = await db
        .select()
        .from(tgLogins)
        .where(and(eq(tgLogins.chatId, String(chatId)), isNull(tgLogins.phone), gt(tgLogins.expiresAt, new Date())))
        .orderBy(desc(tgLogins.createdAt))
        .limit(1);
      if (!row) {
        await telegram.send(chatId, 'Kirish vaqti tugagan. Saytda “Telegram orqali kirish”ni qayta bosing.', { remove_keyboard: true });
        return { ok: true };
      }
      const name = (msg.contact.first_name ?? msg.from.first_name ?? '').trim().slice(0, 40);
      await db.update(tgLogins).set({ phone, firstName: name.length >= 2 ? name : null }).where(eq(tgLogins.tokenHash, row.tokenHash));
      await telegram.send(chatId, '✅ Raqamingiz tasdiqlandi. Saytga qayting — kirish avtomatik davom etadi.', { remove_keyboard: true });
      return { ok: true };
    }

    await telegram.send(chatId, 'Escape’ga kirish uchun saytdagi “Telegram orqali kirish” tugmasini bosing.');
    return { ok: true };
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

import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import rateLimit from '@fastify/rate-limit';
import fastifyStatic from '@fastify/static';
import Fastify, { FastifyReply, FastifyRequest } from 'fastify';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { ZodError } from 'zod';
import type { Config } from './config';
import type { Db } from './db/client';
import { ApiError } from './lib/errors';
import { verifyToken } from './lib/auth';
import type { PaymentProvider } from './lib/payments';
import type { SmsSender } from './lib/sms';
import type { TelegramBot } from './lib/telegram';
import { LocalStorage, type FileStorage } from './lib/storage';
import { adminRoutes } from './routes/admin';
import { paymentRoutes } from './routes/payments';
import { seoRoutes } from './routes/seo';
import { authRoutes } from './routes/auth';
import { guestRoutes } from './routes/guest';
import { hostRoutes } from './routes/host';
import { publicRoutes } from './routes/public';

export interface Deps {
  config: Config;
  db: Db;
  sms: SmsSender;
  /** Telegram login bot; undefined when not configured. */
  telegram?: TelegramBot;
  payments: PaymentProvider;
  storage: FileStorage;
  /** Uniform in [0, 1) for the prize wheel; crypto-random unless a test sets it. */
  random?: () => number;
}

export interface Session {
  userId: string;
  role: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    session: Session | null;
  }
  interface FastifyInstance {
    deps: Deps;
    /** preHandler: 401 unless signed in. */
    requireUser: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
    /** preHandler: 403 unless admin. */
    requireAdmin: (req: FastifyRequest, reply: FastifyReply) => Promise<void>;
  }
}

export async function buildApp(deps: Deps) {
  const app = Fastify({
    logger: process.env.NODE_ENV !== 'test' && { level: 'info' },
    bodyLimit: 1_000_000,
    trustProxy: deps.config.trustProxy,
  });
  app.decorate('deps', deps);
  app.decorateRequest('session', null);

  await app.register(cors, { origin: deps.config.corsOrigins, methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'] });
  if (deps.config.rateLimit) {
    // Generous for browsing; auth routes set much lower limits (SMS cost money).
    await app.register(rateLimit, {
      max: 300,
      timeWindow: '1 minute',
      errorResponseBuilder: (_req, ctx) => ({
        statusCode: 429,
        error: 'rate_limited',
        message: `Juda ko‘p urinish. ${Math.ceil(ctx.ttl / 60000)} daqiqadan keyin qayta urinib ko‘ring`,
      }),
    });
  }
  await app.register(multipart, { limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
  if (deps.storage instanceof LocalStorage) {
    await mkdir(deps.config.uploadDir, { recursive: true });
    await app.register(fastifyStatic, { root: resolve(deps.config.uploadDir), prefix: '/uploads/', decorateReply: false });
  }

  app.addHook('onRequest', async (req) => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) return;
    const claims = await verifyToken(header.slice(7), deps.config.jwtSecret);
    if (claims) req.session = { userId: claims.sub, role: claims.role };
  });

  app.decorate('requireUser', async (req: FastifyRequest) => {
    if (!req.session) throw new ApiError(401, 'Avval tizimga kiring', 'unauthorized');
  });
  app.decorate('requireAdmin', async (req: FastifyRequest) => {
    if (!req.session) throw new ApiError(401, 'Avval tizimga kiring', 'unauthorized');
    if (req.session.role !== 'admin') throw new ApiError(403, 'Faqat administrator uchun', 'forbidden');
  });

  app.setErrorHandler((err, req, reply) => {
    if (err instanceof ApiError) return reply.status(err.status).send({ error: err.code, message: err.message });
    if (err instanceof ZodError) {
      return reply.status(400).send({ error: 'validation', message: 'Ma’lumotlar noto‘g‘ri', issues: err.issues });
    }
    const status = (err as { statusCode?: number }).statusCode;
    if (status === 429) return reply.status(429).send({ error: 'rate_limited', message: (err as Error).message });
    if (status && status < 500) return reply.status(status).send({ error: 'bad_request', message: (err as Error).message });
    req.log.error(err);
    return reply.status(500).send({ error: 'server_error', message: 'Serverda xatolik. Keyinroq urinib ko‘ring' });
  });

  app.get('/api/health', async () => ({ ok: true, demo: deps.config.demo }));
  await app.register(authRoutes, { prefix: '/api' });
  await app.register(publicRoutes, { prefix: '/api' });
  await app.register(guestRoutes, { prefix: '/api' });
  await app.register(hostRoutes, { prefix: '/api/host' });
  await app.register(adminRoutes, { prefix: '/api/admin' });
  await app.register(paymentRoutes, { prefix: '/api/payments' });
  await app.register(seoRoutes, { prefix: '/api/seo' });
  return app;
}

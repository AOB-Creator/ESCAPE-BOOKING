import { FOUNDER_HOSTS } from '../../src/app/core/pricing';
/** All settings come from environment variables (see .env.example). */
process.env.TZ ||= 'Asia/Tashkent';

const env = process.env;
const isProd = env.NODE_ENV === 'production';

function list(v: string | undefined): string[] {
  return (v ?? '').split(',').map((s) => s.trim()).filter(Boolean);
}

export interface Config {
  port: number;
  /** Postgres URL. Empty → embedded PGlite (dev and tests). */
  databaseUrl: string;
  /** PGlite data folder, or 'memory://' for a throwaway database. */
  pgliteDir: string;
  jwtSecret: string;
  /**
   * Demo shortcuts: SMS code is always 1234, hosts can approve their own
   * listings, guests can mark their own arrival. Never enable in production.
   */
  demo: boolean;
  corsOrigins: string[];
  /** Public base URL of this server, used for uploaded photo links. */
  publicUrl: string;
  uploadDir: string;
  sms: { provider: 'console' | 'eskiz'; eskizEmail: string; eskizPassword: string; eskizFrom: string };
  /** Telegram login bot (@BotFather). Off unless all three are set. */
  telegram: { botToken: string; botName: string; webhookSecret: string };
  /** Phones that get the admin role on login (+998XXXXXXXXX). */
  adminPhones: string[];
  /** How many hosts get the "Asoschi uy egasi" rate (FOUNDER_HOSTS in core/pricing). */
  founderHosts: number;
  /** Behind a reverse proxy (Caddy on the VPS): take the client IP from X-Forwarded-For. */
  trustProxy: boolean;
  /** Per-IP request limits (off in tests). */
  rateLimit: boolean;
  /** The guest site; the payment page sends guests back to its /bookings. */
  appUrl: string;
  /** Where the API reads the site's index.html for server-tagged pages (Caddy's internal port). */
  siteIndexUrl: string;
  /** Tests: use this index.html instead of fetching one. */
  indexHtml?: string;
  payments: {
    /** 'fake' until the WLCM / Paylov contract and API documentation arrive. */
    provider: 'fake';
    /** Shared secret that authenticates payment webhooks. */
    webhookSecret: string;
    /** How long unpaid bookings hold their dates. */
    holdMinutes: number;
  };
}

export function loadConfig(overrides: Partial<Config> = {}): Config {
  const demo = env.DEMO_MODE ? env.DEMO_MODE === 'true' : !isProd;
  const jwtSecret = env.JWT_SECRET ?? (isProd ? '' : 'dev-only-secret-change-me');
  if (!jwtSecret) throw new Error('JWT_SECRET is required in production');
  const port = Number(env.PORT ?? 3000);
  const corsOrigins = list(env.CORS_ORIGINS ?? 'http://localhost:4200');
  const webhookSecret = env.PAYMENT_WEBHOOK_SECRET ?? (isProd ? jwtSecret + ':payments' : 'dev-only-webhook-secret');
  return {
    port,
    databaseUrl: env.DATABASE_URL ?? '',
    pgliteDir: env.PGLITE_DIR ?? './.data/pglite',
    jwtSecret,
    demo,
    corsOrigins,
    publicUrl: (env.PUBLIC_URL ?? `http://localhost:${port}`).replace(/\/$/, ''),
    uploadDir: env.UPLOAD_DIR ?? './uploads',
    sms: {
      provider: env.SMS_PROVIDER === 'eskiz' ? 'eskiz' : 'console',
      eskizEmail: env.ESKIZ_EMAIL ?? '',
      eskizPassword: env.ESKIZ_PASSWORD ?? '',
      eskizFrom: env.ESKIZ_FROM ?? '4546',
    },
    telegram: {
      botToken: env.TELEGRAM_BOT_TOKEN ?? '',
      botName: (env.TELEGRAM_BOT_NAME ?? '').replace(/^@/, ''),
      webhookSecret: env.TELEGRAM_WEBHOOK_SECRET ?? '',
    },
    adminPhones: list(env.ADMIN_PHONES),
    founderHosts: Number(env.FOUNDER_HOSTS ?? FOUNDER_HOSTS),
    trustProxy: env.TRUST_PROXY === 'true',
    rateLimit: env.NODE_ENV !== 'test',
    appUrl: (env.APP_URL ?? corsOrigins[0] ?? 'http://localhost:4200').replace(/\/$/, ''),
    siteIndexUrl: env.SITE_INDEX_URL ?? 'http://web:8080/index.html',
    payments: {
      provider: 'fake',
      webhookSecret,
      holdMinutes: Number(env.PAYMENT_HOLD_MINUTES ?? 15),
    },
    ...overrides,
  };
}

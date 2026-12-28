import { buildApp } from './app';
import { loadConfig } from './config';
import { openDatabase } from './db/client';
import { seed } from './db/seed';
import { FakePayments } from './lib/payments';
import { createSms } from './lib/sms';
import { createTelegram } from './lib/telegram';
import { createStorage } from './lib/storage';

/** Opens the database (applying migrations and the starter data) and builds the app. */
export async function createServer() {
  const config = loadConfig();
  const database = await openDatabase(config);
  await seed(database.db);
  const app = await buildApp({
    config,
    db: database.db,
    sms: createSms(config),
    telegram: createTelegram(config),
    payments: new FakePayments(config.publicUrl, config.payments.webhookSecret),
    storage: createStorage(config),
  });
  if (config.demo) app.log.warn('DEMO_MODE is on: SMS code is always 1234 and nobody gets the admin role.');
  return { app, config, close: database.close };
}

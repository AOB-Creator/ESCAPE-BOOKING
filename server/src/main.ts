import { buildApp } from './app';
import { loadConfig } from './config';
import { openDatabase } from './db/client';
import { seed } from './db/seed';
import { FakePayments } from './lib/payments';
import { createSms } from './lib/sms';
import { LocalStorage } from './lib/storage';

const config = loadConfig();
const { db, close } = await openDatabase(config);
if (await seed(db)) console.log('Seeded starter dachas');

const app = await buildApp({
  config,
  db,
  sms: createSms(config),
  payments: new FakePayments(),
  storage: new LocalStorage(config.uploadDir, config.publicUrl),
});
if (config.demo) app.log.warn('DEMO_MODE is on: SMS code is always 1234. Turn it off in production.');

const shutdown = async () => {
  await app.close();
  await close();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

await app.listen({ port: config.port, host: '0.0.0.0' });

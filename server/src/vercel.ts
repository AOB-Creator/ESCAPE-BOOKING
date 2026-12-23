import type { IncomingMessage, ServerResponse } from 'node:http';
import { createServer } from './server';

/** One app per function instance, built on the first request. */
let ready: Promise<Awaited<ReturnType<typeof createServer>>['app']> | null = null;

function app() {
  ready ??= createServer().then(async ({ app }) => {
    await app.ready();
    return app;
  });
  // Let the next request retry if start-up failed (e.g. the database was unreachable).
  ready.catch(() => (ready = null));
  return ready;
}

export default async function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    (await app()).server.emit('request', req, res);
  } catch (err) {
    console.error(err);
    res.statusCode = 503;
    res.setHeader('content-type', 'application/json');
    res.end(JSON.stringify({ error: 'unavailable', message: 'Server ishga tushmadi. Keyinroq urinib ko‘ring' }));
  }
}

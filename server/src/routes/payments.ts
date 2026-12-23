import { eq } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { bookings, dachas, payments as paymentsTable } from '../db/schema';
import { badRequest, notFound } from '../lib/errors';
import { FakePayments, type PaymentEvent } from '../lib/payments';
import { handlePaymentEvent } from '../services/bookings';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const sum = (n: number) => n.toLocaleString('ru-RU').replace(/\u00a0/g, ' ') + ' so‘m';

/** Provider callbacks, plus the test provider's payment page. */
export async function paymentRoutes(app: FastifyInstance) {
  const { db, payments: provider, config } = app.deps;

  // Signatures are computed over the exact bytes received.
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (_req, body, done) => done(null, body));

  app.post<{ Params: { provider: string } }>('/webhook/:provider', async (req, reply) => {
    if (req.params.provider !== provider.name) throw notFound('Noma’lum to‘lov tizimi');
    const raw = typeof req.body === 'string' ? req.body : '';
    const event = provider.parseWebhook(req.headers, raw);
    if (!event) {
      req.log.warn('payment webhook with a bad signature');
      return reply.status(401).send({ error: 'bad_signature' });
    }
    const outcome = await handlePaymentEvent(db, provider, event);
    req.log.info({ paymentId: event.paymentId, outcome }, 'payment webhook');
    return { ok: true, outcome };
  });

  if (!(provider instanceof FakePayments)) return;
  const fake = provider;

  /** Stand-in for the provider's hosted page. Moves no money. */
  app.get<{ Params: { id: string } }>('/fake/:id', async (req, reply) => {
    const id = z.string().uuid().safeParse(req.params.id);
    if (!id.success) throw notFound('To‘lov topilmadi');
    const [row] = await db
      .select({ p: paymentsTable, name: dachas.content })
      .from(paymentsTable)
      .innerJoin(bookings, eq(bookings.id, paymentsTable.bookingId))
      .innerJoin(dachas, eq(dachas.id, bookings.dachaId))
      .where(eq(paymentsTable.id, id.data));
    if (!row) throw notFound('To‘lov topilmadi');
    const open = row.p.status === 'created';
    const back = `${config.appUrl}/bookings?booking=${row.p.bookingId}`;
    reply.type('text/html; charset=utf-8').header('cache-control', 'no-store');
    return `<!doctype html><html lang="uz"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>To‘lov — test</title>
<style>body{font-family:system-ui,sans-serif;background:#f4f4f2;margin:0;display:grid;place-items:center;min-height:100vh;color:#111}
main{background:#fff;border-radius:24px;padding:28px;width:min(360px,90vw);box-shadow:0 8px 30px #0001}
.tag{display:inline-block;background:#ffe9a8;border-radius:99px;padding:4px 10px;font-size:12px;font-weight:600}
h1{font-size:30px;margin:14px 0 4px}p{color:#666;margin:0 0 18px}button,a{display:block;width:100%;box-sizing:border-box;border:0;border-radius:99px;padding:15px;font:600 16px system-ui;text-align:center;text-decoration:none;cursor:pointer;margin-top:10px}
.pay{background:#111;color:#fff}.no{background:#eee;color:#111}</style></head><body><main>
<span class="tag">Test to‘lov · pul yechilmaydi</span>
<h1>${esc(sum(row.p.amount))}</h1><p>${esc(row.name.name)} · ${esc(row.p.method.toUpperCase())}</p>
${
  open
    ? `<form method="post"><button class="pay" name="result" value="paid">To‘lash</button>
<button class="no" name="result" value="failed">Bekor qilish</button></form>`
    : `<p>Bu to‘lov yopilgan.</p><a class="no" href="${esc(back)}">Saytga qaytish</a>`
}
</main></body></html>`;
  });

  app.addContentTypeParser('application/x-www-form-urlencoded', { parseAs: 'string' }, (_req, body, done) =>
    done(null, Object.fromEntries(new URLSearchParams(body as string))),
  );

  /** The test page's buttons: sends itself a signed webhook, as the real provider would, then returns to the site. */
  app.post<{ Params: { id: string }; Body: { result?: string } }>('/fake/:id', async (req, reply) => {
    const id = z.string().uuid().safeParse(req.params.id);
    if (!id.success) throw notFound('To‘lov topilmadi');
    const result = req.body?.result;
    if (result !== 'paid' && result !== 'failed') throw badRequest('Natija noto‘g‘ri');
    const [p] = await db.select().from(paymentsTable).where(eq(paymentsTable.id, id.data));
    if (!p) throw notFound('To‘lov topilmadi');
    const event: PaymentEvent = { paymentId: p.id, providerRef: p.providerRef ?? 'fake_' + p.id, status: result, amount: p.amount };
    const { body, signature } = fake.signedEvent(event);
    const res = await app.inject({
      method: 'POST',
      url: `/api/payments/webhook/${fake.name}`,
      headers: { 'content-type': 'application/json', 'x-escape-signature': signature },
      payload: body,
    });
    if (res.statusCode !== 200) req.log.error({ body: res.body }, 'fake webhook failed');
    return reply.redirect(`${config.appUrl}/bookings?booking=${p.bookingId}`, 303);
  });
}

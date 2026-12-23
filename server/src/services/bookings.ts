import { and, eq, gt, gte, inArray, lt, lte, ne, or, type SQL } from 'drizzle-orm';
import type { Booking, DateRange, PaymentMethod } from '../../../src/app/core/models';
import { priceBreakdown } from '../../../src/app/core/loyalty';
import { hostPayout, stayQuote } from '../../../src/app/core/pricing';
import { addDays, todayIso } from '../../../src/app/core/util/format';
import type { Db } from '../db/client';
import { blocks, bookings, dachas, paymentSplits, payments, pointsEntries } from '../db/schema';
import { ApiError, badRequest, conflict, notFound } from '../lib/errors';
import { toBooking } from '../lib/mappers';
import type { PaymentEvent, PaymentProvider } from '../lib/payments';
import { creditBooking } from './loyalty';

export interface BookingRequest {
  dachaId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  paymentMethod: PaymentMethod;
}

/** Bookings that hold their dates: paid ones, and unpaid ones still within their payment window. */
function holdsDates(now = new Date()): SQL {
  return or(
    inArray(bookings.status, ['pending', 'completed']),
    and(eq(bookings.status, 'awaiting_payment'), gt(bookings.expiresAt, now)),
  )!;
}

/** Unpaid bookings past their window release their dates. */
export async function expireStale(db: Db) {
  const gone = await db
    .update(bookings)
    .set({ status: 'expired' })
    .where(and(eq(bookings.status, 'awaiting_payment'), lte(bookings.expiresAt, new Date())))
    .returning({ id: bookings.id });
  if (gone.length) {
    await db
      .update(payments)
      .set({ status: 'expired' })
      .where(and(inArray(payments.bookingId, gone.map((g) => g.id)), eq(payments.status, 'created')));
  }
}

/** Booked (or held) and host-blocked ranges for the given dachas (all if omitted). */
export async function busyMap(db: Db, dachaIds?: string[]): Promise<Record<string, DateRange[]>> {
  const today = todayIso();
  const map: Record<string, DateRange[]> = {};
  const add = (id: string, r: DateRange) => (map[id] ??= []).push(r);
  const bookingRows = await db
    .select({ dachaId: bookings.dachaId, from: bookings.checkIn, to: bookings.checkOut })
    .from(bookings)
    .where(and(holdsDates(), gt(bookings.checkOut, today), dachaIds ? inArray(bookings.dachaId, dachaIds) : undefined));
  for (const r of bookingRows) add(r.dachaId, { from: r.from, to: r.to });
  const blockRows = await db
    .select()
    .from(blocks)
    .where(and(gte(blocks.day, today), dachaIds ? inArray(blocks.dachaId, dachaIds) : undefined));
  for (const r of blockRows) add(r.dachaId, { from: r.day, to: addDays(r.day, 1) });
  return map;
}

/** True when nothing but `exceptId` holds these nights. Call inside a transaction holding the dacha row lock. */
async function datesFree(tx: Db, dachaId: string, from: string, to: string, exceptId?: string) {
  const [taken] = await tx
    .select({ id: bookings.id })
    .from(bookings)
    .where(
      and(
        eq(bookings.dachaId, dachaId),
        holdsDates(),
        lt(bookings.checkIn, to),
        gt(bookings.checkOut, from),
        exceptId ? ne(bookings.id, exceptId) : undefined,
      ),
    )
    .limit(1);
  if (taken) return false;
  const [closed] = await tx
    .select({ day: blocks.day })
    .from(blocks)
    .where(and(eq(blocks.dachaId, dachaId), gte(blocks.day, from), lt(blocks.day, to)))
    .limit(1);
  return !closed;
}

export interface CheckoutOptions {
  holdMinutes: number;
  /** Validated page of our app the provider returns the guest to. */
  returnUrl: string;
}

/**
 * Step 1 of 2: prices the stay on the server, holds the dates for the
 * payment window (row lock on the dacha, so two guests can never hold the
 * same nights) and opens a checkout with the provider. The booking is
 * confirmed only by the provider's webhook (`handlePaymentEvent`).
 */
export async function createBooking(
  db: Db,
  provider: PaymentProvider,
  userId: string,
  req: BookingRequest,
  opts: CheckoutOptions,
): Promise<Booking> {
  if (req.checkIn < todayIso()) throw badRequest('Kelish sanasi o‘tib ketgan');
  await expireStale(db);
  const { booking, payment, dachaName } = await db.transaction(async (tx) => {
    const [dacha] = await tx.select().from(dachas).where(eq(dachas.id, req.dachaId)).for('update');
    if (!dacha || dacha.status !== 'published') throw notFound('Dacha topilmadi');
    if (dacha.ownerId === userId) throw badRequest('O‘z dachangizni bron qila olmaysiz');
    if (req.guests < 1 || req.guests > dacha.maxGuests) throw badRequest(`Ko‘pi bilan ${dacha.maxGuests} mehmon`);
    const quote = stayQuote(dacha, req.checkIn, req.checkOut);
    if (quote.nights < 1) throw badRequest('Sanalarni tekshiring');
    if (quote.nights > 30) throw badRequest('Ko‘pi bilan 30 kecha bron qilinadi');
    if (quote.tooShort) throw badRequest(`Kamida ${dacha.minNights} kecha bron qilinadi`);
    if (!(await datesFree(tx as unknown as Db, dacha.id, req.checkIn, req.checkOut))) {
      throw conflict('Bu sanalarda dacha band. Boshqa sanani tanlang', 'dates_taken');
    }
    // Points are earned only (see REDEMPTION_ENABLED): the guest pays the full price.
    const price = priceBreakdown(quote.subtotal, 0, false);
    const [booking] = await tx
      .insert(bookings)
      .values({
        userId,
        dachaId: dacha.id,
        checkIn: req.checkIn,
        checkOut: req.checkOut,
        nights: quote.nights,
        guests: req.guests,
        subtotal: price.subtotal,
        pointsUsed: 0,
        paid: price.paid,
        pointsEarned: price.pointsEarned,
        paymentMethod: req.paymentMethod,
        status: 'awaiting_payment',
        expiresAt: new Date(Date.now() + opts.holdMinutes * 60_000),
      })
      .returning();
    const [payment] = await tx
      .insert(payments)
      .values({ bookingId: booking.id, provider: provider.name, method: req.paymentMethod, amount: price.paid })
      .returning();
    return { booking, payment, dachaName: dacha.content.name };
  });

  try {
    const sep = opts.returnUrl.includes('?') ? '&' : '?';
    const checkout = await provider.createCheckout({
      paymentId: payment.id,
      amount: payment.amount,
      method: req.paymentMethod,
      description: `${dachaName}, ${booking.checkIn} – ${booking.checkOut}`,
      returnUrl: `${opts.returnUrl}${sep}booking=${booking.id}`,
    });
    await db
      .update(payments)
      .set({ checkoutUrl: checkout.checkoutUrl, providerRef: checkout.providerRef ?? null })
      .where(eq(payments.id, payment.id));
    return { ...toBooking(booking), checkoutUrl: checkout.checkoutUrl };
  } catch (err) {
    await db.update(bookings).set({ status: 'expired' }).where(eq(bookings.id, booking.id));
    await db.update(payments).set({ status: 'failed' }).where(eq(payments.id, payment.id));
    throw new ApiError(502, 'To‘lov tizimi javob bermadi. Birozdan keyin urinib ko‘ring', 'provider_error');
  }
}

export type PaymentOutcome = 'paid' | 'failed' | 'duplicate' | 'refunded' | 'mismatch';

/**
 * Step 2 of 2, from the provider's verified webhook. Idempotent: repeated
 * notifications change nothing. A payment that arrives after its window,
 * when someone else has taken the dates meanwhile, is refunded.
 */
export async function handlePaymentEvent(db: Db, provider: PaymentProvider, event: PaymentEvent): Promise<PaymentOutcome> {
  const result = await db.transaction(async (tx) => {
    const [p] = await tx.select().from(payments).where(eq(payments.id, event.paymentId)).for('update');
    if (!p) throw notFound('To‘lov topilmadi');
    if (p.status !== 'created' && p.status !== 'expired') return { outcome: 'duplicate' as const };
    const seen = { lastEvent: event, providerRef: event.providerRef || p.providerRef };

    if (event.status === 'failed') {
      await tx.update(payments).set({ ...seen, status: 'failed' }).where(eq(payments.id, p.id));
      await tx
        .update(bookings)
        .set({ status: 'expired' })
        .where(and(eq(bookings.id, p.bookingId), eq(bookings.status, 'awaiting_payment')));
      return { outcome: 'failed' as const };
    }
    if (event.amount !== p.amount) {
      await tx.update(payments).set({ ...seen, status: 'failed' }).where(eq(payments.id, p.id));
      return { outcome: 'mismatch' as const };
    }

    const [b] = await tx.select().from(bookings).where(eq(bookings.id, p.bookingId)).for('update');
    const [d] = await tx.select().from(dachas).where(eq(dachas.id, b.dachaId)).for('update');
    const inWindow = b.status === 'awaiting_payment' && b.expiresAt! > new Date();
    const late = (b.status === 'awaiting_payment' || b.status === 'expired') && !inWindow;
    const ok = inWindow || (late && (await datesFree(tx as unknown as Db, b.dachaId, b.checkIn, b.checkOut, b.id)));
    if (!ok) {
      await tx.update(payments).set({ ...seen, status: 'refunding', paidAt: new Date() }).where(eq(payments.id, p.id));
      await tx.update(bookings).set({ status: 'expired' }).where(eq(bookings.id, b.id));
      return { outcome: 'refund' as const, payment: { ...p, providerRef: seen.providerRef } };
    }

    await tx.update(payments).set({ ...seen, status: 'paid', paidAt: new Date() }).where(eq(payments.id, p.id));
    await tx.update(bookings).set({ status: 'pending', expiresAt: null }).where(eq(bookings.id, b.id));
    if (b.pointsEarned > 0) {
      await tx
        .insert(pointsEntries)
        .values({ userId: b.userId, kind: 'pending', points: b.pointsEarned, title: d.content.name, bookingId: b.id });
    }
    // Host gets 90% of the stay price; the rest is our fee (acquiring costs come out of it).
    const host = Math.min(p.amount, hostPayout(b.subtotal));
    await tx.insert(paymentSplits).values([
      { paymentId: p.id, recipient: 'host', hostId: d.ownerId, amount: host },
      { paymentId: p.id, recipient: 'platform', amount: p.amount - host },
    ]);
    return { outcome: 'paid' as const };
  });

  if (result.outcome === 'refund') {
    const p = result.payment;
    await provider.refund({ id: p.id, providerRef: p.providerRef, amount: p.amount }, p.amount);
    await db.update(payments).set({ status: 'refunded' }).where(eq(payments.id, p.id));
    return 'refunded';
  }
  return result.outcome;
}

/** Deferred split: pays out the held parts of a completed booking. Failures stay held and are retried. */
export async function releaseSplits(db: Db, provider: PaymentProvider, bookingId: string) {
  const [p] = await db
    .select()
    .from(payments)
    .where(and(eq(payments.bookingId, bookingId), eq(payments.status, 'paid')));
  if (!p) return;
  const held = await db
    .select()
    .from(paymentSplits)
    .where(and(eq(paymentSplits.paymentId, p.id), eq(paymentSplits.status, 'held')));
  if (!held.length) return;
  try {
    await provider.releaseSplit(
      { id: p.id, providerRef: p.providerRef, amount: p.amount },
      held.map((s) => ({ recipient: s.recipient as 'host' | 'platform', hostId: s.hostId, amount: s.amount })),
    );
    await db
      .update(paymentSplits)
      .set({ status: 'released', releasedAt: new Date(), error: null })
      .where(inArray(paymentSplits.id, held.map((s) => s.id)));
  } catch (err) {
    await db
      .update(paymentSplits)
      .set({ error: String((err as Error).message ?? err).slice(0, 300) })
      .where(inArray(paymentSplits.id, held.map((s) => s.id)));
  }
}

/** Guest arrived: booking completes, points are credited, the host is paid. */
export async function completeBooking(db: Db, provider: PaymentProvider, bookingId: string) {
  const done = await db.transaction(async (tx) => {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).for('update');
    if (!b) throw notFound('Bron topilmadi');
    if (b.status !== 'pending') return b.status === 'completed';
    await tx.update(bookings).set({ status: 'completed', arrivedAt: new Date() }).where(eq(bookings.id, bookingId));
    await creditBooking(tx as unknown as Db, bookingId);
    return true;
  });
  if (done) await releaseSplits(db, provider, bookingId);
}

/**
 * Housekeeping on read: stays whose check-out day has come count as
 * arrived, unpaid holds expire, and payouts that failed are retried.
 */
export async function completeFinishedStays(db: Db, provider: PaymentProvider) {
  await expireStale(db);
  const due = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(eq(bookings.status, 'pending'), lte(bookings.checkOut, todayIso())));
  for (const b of due) await completeBooking(db, provider, b.id);
  const retry = await db
    .selectDistinct({ id: payments.bookingId })
    .from(paymentSplits)
    .innerJoin(payments, eq(payments.id, paymentSplits.paymentId))
    .innerJoin(bookings, eq(bookings.id, payments.bookingId))
    .where(and(eq(paymentSplits.status, 'held'), eq(bookings.status, 'completed')));
  for (const r of retry) await releaseSplits(db, provider, r.id);
}

/** Checkout links of the given unpaid bookings. */
export async function checkoutLinks(db: Db, bookingIds: string[]) {
  if (!bookingIds.length) return new Map<string, string>();
  const rows = await db
    .select({ bookingId: payments.bookingId, url: payments.checkoutUrl })
    .from(payments)
    .where(and(inArray(payments.bookingId, bookingIds), eq(payments.status, 'created')));
  return new Map(rows.filter((r) => r.url).map((r) => [r.bookingId, r.url!]));
}


import { and, eq, gt, gte, inArray, lt, lte, ne } from 'drizzle-orm';
import type { Booking, DateRange, PaymentMethod } from '../../../src/app/core/models';
import { priceBreakdown } from '../../../src/app/core/loyalty';
import { stayQuote } from '../../../src/app/core/pricing';
import { addDays, todayIso } from '../../../src/app/core/util/format';
import type { Db } from '../db/client';
import { blocks, bookings, dachas, pointsEntries, users } from '../db/schema';
import { badRequest, conflict, notFound } from '../lib/errors';
import { toBooking } from '../lib/mappers';
import type { PaymentProvider } from '../lib/payments';
import { creditBooking, loyaltyAccount } from './loyalty';

export interface BookingRequest {
  dachaId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  usePoints: boolean;
  paymentMethod: PaymentMethod;
}

/** Booked and host-blocked ranges for the given dachas (all published ones if omitted). */
export async function busyMap(db: Db, dachaIds?: string[]): Promise<Record<string, DateRange[]>> {
  const today = todayIso();
  const map: Record<string, DateRange[]> = {};
  const add = (id: string, r: DateRange) => (map[id] ??= []).push(r);
  const bookingRows = await db
    .select({ dachaId: bookings.dachaId, from: bookings.checkIn, to: bookings.checkOut })
    .from(bookings)
    .where(and(ne(bookings.status, 'cancelled'), gt(bookings.checkOut, today), dachaIds ? inArray(bookings.dachaId, dachaIds) : undefined));
  for (const r of bookingRows) add(r.dachaId, { from: r.from, to: r.to });
  const blockRows = await db
    .select()
    .from(blocks)
    .where(and(gte(blocks.day, today), dachaIds ? inArray(blocks.dachaId, dachaIds) : undefined));
  for (const r of blockRows) add(r.dachaId, { from: r.day, to: addDays(r.day, 1) });
  return map;
}

/**
 * Prices the stay on the server, re-checks the calendar under a row lock,
 * charges the guest and writes the booking plus its points in one
 * transaction — two guests can never book the same nights.
 */
export async function createBooking(db: Db, payments: PaymentProvider, userId: string, req: BookingRequest): Promise<Booking> {
  if (req.checkIn < todayIso()) throw badRequest('Kelish sanasi o‘tib ketgan');
  return db.transaction(async (tx) => {
    const [dacha] = await tx.select().from(dachas).where(eq(dachas.id, req.dachaId)).for('update');
    if (!dacha || dacha.status !== 'published') throw notFound('Dacha topilmadi');
    if (dacha.ownerId === userId) throw badRequest('O‘z dachangizni bron qila olmaysiz');
    if (req.guests < 1 || req.guests > dacha.maxGuests) throw badRequest(`Ko‘pi bilan ${dacha.maxGuests} mehmon`);
    const quote = stayQuote(dacha, req.checkIn, req.checkOut);
    if (quote.nights < 1) throw badRequest('Sanalarni tekshiring');
    if (quote.nights > 30) throw badRequest('Ko‘pi bilan 30 kecha bron qilinadi');
    if (quote.tooShort) throw badRequest(`Kamida ${dacha.minNights} kecha bron qilinadi`);

    const [taken] = await tx
      .select({ id: bookings.id })
      .from(bookings)
      .where(and(eq(bookings.dachaId, dacha.id), ne(bookings.status, 'cancelled'), lt(bookings.checkIn, req.checkOut), gt(bookings.checkOut, req.checkIn)))
      .limit(1);
    const [closed] = await tx
      .select({ day: blocks.day })
      .from(blocks)
      .where(and(eq(blocks.dachaId, dacha.id), gte(blocks.day, req.checkIn), lt(blocks.day, req.checkOut)))
      .limit(1);
    if (taken || closed) throw conflict('Bu sanalarda dacha band. Boshqa sanani tanlang', 'dates_taken');

    // Serialise point spending per guest.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for('update');
    const account = await loyaltyAccount(tx as unknown as Db, userId);
    const price = priceBreakdown(quote.subtotal, account.balance, req.usePoints);

    const payment = await payments.charge(req.paymentMethod, price.paid, dacha.id);
    if (!payment.ok) throw badRequest(payment.error ?? 'To‘lov amalga oshmadi', 'payment_failed');

    const [row] = await tx
      .insert(bookings)
      .values({
        userId,
        dachaId: dacha.id,
        checkIn: req.checkIn,
        checkOut: req.checkOut,
        nights: quote.nights,
        guests: req.guests,
        subtotal: price.subtotal,
        pointsUsed: price.pointsUsed,
        paid: price.paid,
        pointsEarned: price.pointsEarned,
        paymentMethod: req.paymentMethod,
        paymentRef: payment.ref,
      })
      .returning();
    const title = dacha.content.name;
    if (price.pointsUsed > 0) await tx.insert(pointsEntries).values({ userId, kind: 'spent', points: price.pointsUsed, title, bookingId: row.id });
    if (price.pointsEarned > 0) await tx.insert(pointsEntries).values({ userId, kind: 'pending', points: price.pointsEarned, title, bookingId: row.id });
    return toBooking(row);
  });
}

/** Guest arrived: booking completes and its points are credited. */
export async function completeBooking(db: Db, bookingId: string) {
  await db.transaction(async (tx) => {
    const [b] = await tx.select().from(bookings).where(eq(bookings.id, bookingId)).for('update');
    if (!b) throw notFound('Bron topilmadi');
    if (b.status !== 'pending') return;
    await tx.update(bookings).set({ status: 'completed', arrivedAt: new Date() }).where(eq(bookings.id, bookingId));
    await creditBooking(tx as unknown as Db, bookingId);
  });
}

/** Stays whose check-out day has come are treated as arrived if the host never confirmed. */
export async function completeFinishedStays(db: Db) {
  const due = await db
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(eq(bookings.status, 'pending'), lte(bookings.checkOut, todayIso())));
  for (const b of due) await completeBooking(db, b.id);
}


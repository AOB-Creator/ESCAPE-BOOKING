import { randomInt } from 'node:crypto';
import { and, eq, gte, inArray, ne, sql } from 'drizzle-orm';
import type { Booking, BookingPrize, PrizeStatus } from '../../../src/app/core/models';
import { drawPrize, prizeById, segmentFor, spinBudget, type SpinLimits } from '../../../src/app/core/prize-wheel';
import type { Db } from '../db/client';
import { bookings, dachas, paymentSplits, payments, pointsEntries, prizeSpins } from '../db/schema';
import { badRequest, forbidden, notFound } from '../lib/errors';

type SpinRow = typeof prizeSpins.$inferSelect;

/** Serialises spins, so two at once can never both spend the same pool money. */
const POOL_LOCK = 734_221;

function monthStart(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

export function toPrize(r: SpinRow): BookingPrize {
  return { id: r.prizeId, kind: r.kind as BookingPrize['kind'], title: r.title, emoji: prizeById(r.prizeId).emoji, cost: r.cost, status: r.status as PrizeStatus };
}

/** The month's pool: what paid bookings added, minus what prizes have cost. */
async function limitsFor(db: Db, subtotal: number, platformShare: number, commission: number): Promise<SpinLimits> {
  const from = monthStart();
  const paid = await db
    .select({ subtotal: bookings.subtotal, bp: bookings.commissionBp })
    .from(payments)
    .innerJoin(bookings, eq(bookings.id, payments.bookingId))
    .where(and(gte(payments.paidAt, from), inArray(bookings.status, ['pending', 'completed'])));
  const added = paid.reduce((s, r) => s + spinBudget(r.subtotal, r.bp / 10_000), 0);
  const won = await db
    .select({ prizeId: prizeSpins.prizeId, kind: prizeSpins.kind, cost: prizeSpins.cost })
    .from(prizeSpins)
    .where(and(gte(prizeSpins.createdAt, from), ne(prizeSpins.status, 'cancelled')));
  const spent = won.reduce((s, r) => s + r.cost, 0);
  const wonThisMonth: Record<string, number> = {};
  for (const w of won) if (w.kind === 'item') wonThisMonth[w.prizeId] = (wonThisMonth[w.prizeId] ?? 0) + 1;
  return { subtotal, commission, platformShare, poolLeft: added - spent, wonThisMonth };
}

/**
 * The guest spins the wheel for a paid booking. The server draws the
 * result; the page only shows it. Spinning twice returns the first result.
 */
export async function spin(
  db: Db,
  userId: string,
  bookingId: string,
  random: () => number = () => randomInt(0, 1_000_000) / 1_000_000,
): Promise<{ prize: BookingPrize; segment: number }> {
  return db.transaction(async (tx) => {
    const t = tx as unknown as Db;
    await t.execute(sql`select pg_advisory_xact_lock(${POOL_LOCK})`);
    const [b] = await t.select().from(bookings).where(eq(bookings.id, bookingId)).for('update');
    if (!b) throw notFound('Bron topilmadi');
    if (b.userId !== userId) throw forbidden('Bu sizning broningiz emas');
    const [done] = await t.select().from(prizeSpins).where(eq(prizeSpins.bookingId, b.id));
    if (done) return { prize: toPrize(done), segment: segmentFor(done.prizeId) };
    if (b.status !== 'pending') throw badRequest('Baraban to‘langan va hali boshlanmagan bron uchun aylantiriladi');

    const [p] = await t.select().from(payments).where(and(eq(payments.bookingId, b.id), eq(payments.status, 'paid')));
    if (!p) throw badRequest('To‘lov hali tasdiqlanmagan');
    const [ours] = await t
      .select({ amount: paymentSplits.amount })
      .from(paymentSplits)
      .where(and(eq(paymentSplits.paymentId, p.id), eq(paymentSplits.recipient, 'platform')));
    const [d] = await t.select({ ownerId: dachas.ownerId }).from(dachas).where(eq(dachas.id, b.dachaId));

    const limits = await limitsFor(t, b.subtotal, ours?.amount ?? 0, b.commissionBp / 10_000);
    const prize = drawPrize(random(), limits);
    const [row] = await t
      .insert(prizeSpins)
      .values({ bookingId: b.id, userId, hostId: d?.ownerId ?? null, prizeId: prize.id, kind: prize.kind, title: prize.title, cost: prize.cost })
      .returning();
    // Bonus money waits for the stay, like cashback: credited at check-in, dropped on cancel.
    if (prize.kind === 'points') {
      await t.insert(pointsEntries).values({ userId, kind: 'pending', points: prize.cost, title: `Baraban: ${prize.title}`, bookingId: b.id });
    }
    return { prize: toPrize(row), segment: segmentFor(prize.id) };
  });
}

/** Guest arrived: the prize counts as given, and the host gets an item's cost back with the payout. */
export async function deliverPrize(db: Db, bookingId: string) {
  const [s] = await db.select().from(prizeSpins).where(and(eq(prizeSpins.bookingId, bookingId), eq(prizeSpins.status, 'won')));
  if (!s) return;
  if (s.kind === 'item' && s.cost > 0) {
    const [p] = await db.select().from(payments).where(eq(payments.bookingId, bookingId));
    const held = p
      ? await db.select().from(paymentSplits).where(and(eq(paymentSplits.paymentId, p.id), eq(paymentSplits.status, 'held')))
      : [];
    const host = held.find((x) => x.recipient === 'host');
    const ours = held.find((x) => x.recipient === 'platform');
    if (host && ours) {
      const move = Math.min(s.cost, ours.amount);
      await db.update(paymentSplits).set({ amount: host.amount + move }).where(eq(paymentSplits.id, host.id));
      await db.update(paymentSplits).set({ amount: ours.amount - move }).where(eq(paymentSplits.id, ours.id));
    }
  }
  await db.update(prizeSpins).set({ status: 'delivered' }).where(eq(prizeSpins.id, s.id));
}

/** Booking cancelled: so is its prize (pending bonus is removed with the booking's other pending points). */
export async function cancelPrize(db: Db, bookingId: string) {
  await db.update(prizeSpins).set({ status: 'cancelled' }).where(and(eq(prizeSpins.bookingId, bookingId), eq(prizeSpins.status, 'won')));
}

/** Adds the prize (or the chance to spin) to bookings sent to the page. */
export async function withPrizes<T extends Booking>(db: Db, list: T[]): Promise<T[]> {
  if (!list.length) return list;
  const rows = await db.select().from(prizeSpins).where(inArray(prizeSpins.bookingId, list.map((b) => b.id)));
  const by = new Map(rows.map((r) => [r.bookingId, r]));
  return list.map((b) => {
    const r = by.get(b.id);
    if (r) return { ...b, prize: toPrize(r) };
    return b.status === 'pending' ? { ...b, canSpin: true } : b;
  });
}

/** For the admin: this month's spins and what they cost. */
export async function prizeStats(db: Db) {
  const from = monthStart();
  const rows = await db.select().from(prizeSpins).where(gte(prizeSpins.createdAt, from));
  const live = rows.filter((r) => r.status !== 'cancelled');
  const paid = await db
    .select({ subtotal: bookings.subtotal, bp: bookings.commissionBp })
    .from(payments)
    .innerJoin(bookings, eq(bookings.id, payments.bookingId))
    .where(and(gte(payments.paidAt, from), inArray(bookings.status, ['pending', 'completed'])));
  const pool = paid.reduce((s, r) => s + spinBudget(r.subtotal, r.bp / 10_000), 0);
  const byPrize: Record<string, number> = {};
  for (const r of live) byPrize[r.prizeId] = (byPrize[r.prizeId] ?? 0) + 1;
  return {
    spins: live.length,
    won: live.filter((r) => r.kind !== 'none').length,
    cost: live.reduce((s, r) => s + r.cost, 0),
    pool,
    byPrize,
  };
}

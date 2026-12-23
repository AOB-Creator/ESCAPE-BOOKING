import { and, count, desc, eq } from 'drizzle-orm';
import { WELCOME_BONUS } from '../../../src/app/core/loyalty';
import type { LoyaltyAccount, PointsEntryKind } from '../../../src/app/core/models';
import type { Db } from '../db/client';
import { bookings, pointsEntries } from '../db/schema';

export { WELCOME_BONUS };

/** Completed stays of a guest: they set the cashback level. */
export async function completedStays(db: Db, userId: string): Promise<number> {
  const [r] = await db
    .select({ n: count() })
    .from(bookings)
    .where(and(eq(bookings.userId, userId), eq(bookings.status, 'completed')));
  return Number(r?.n ?? 0);
}

/** The account is derived from the ledger (amounts in so'm): nothing to keep in sync. */
export async function loyaltyAccount(db: Db, userId: string): Promise<LoyaltyAccount> {
  const rows = await db.select().from(pointsEntries).where(eq(pointsEntries.userId, userId)).orderBy(desc(pointsEntries.createdAt));
  let balance = 0;
  let pending = 0;
  let lifetime = 0;
  for (const r of rows) {
    if (r.kind === 'bonus' || r.kind === 'earned') {
      balance += r.points;
      lifetime += r.points;
    } else if (r.kind === 'spent') balance -= r.points;
    else if (r.kind === 'pending') pending += r.points;
  }
  return {
    balance,
    pending,
    lifetime,
    stays: await completedStays(db, userId),
    history: rows.map((r) => ({
      id: r.id,
      kind: r.kind as PointsEntryKind,
      points: r.points,
      title: r.title,
      bookingId: r.bookingId ?? undefined,
      date: r.createdAt.toISOString(),
    })),
  };
}

export async function addWelcomeBonus(db: Db, userId: string) {
  await db.insert(pointsEntries).values({ userId, kind: 'bonus', points: WELCOME_BONUS, title: 'Xush kelibsiz bonusi' });
}

/** Moves a booking's pending cashback onto the wallet. */
export async function creditBooking(db: Db, bookingId: string) {
  await db
    .update(pointsEntries)
    .set({ kind: 'earned' })
    .where(and(eq(pointsEntries.bookingId, bookingId), eq(pointsEntries.kind, 'pending')));
}

/** Gives back the wallet money a booking had taken (unpaid booking expired or cancelled). */
export async function returnSpent(db: Db, bookingId: string) {
  await db.delete(pointsEntries).where(and(eq(pointsEntries.bookingId, bookingId), eq(pointsEntries.kind, 'spent')));
}

/** Cancelled paid booking: the wallet gets back the same share as the card. */
export async function returnSpentShare(db: Db, bookingId: string, used: number, refundShare: number) {
  const back = Math.round(used * refundShare);
  if (back <= 0) return;
  if (back >= used) return returnSpent(db, bookingId);
  await db
    .update(pointsEntries)
    .set({ points: used - back })
    .where(and(eq(pointsEntries.bookingId, bookingId), eq(pointsEntries.kind, 'spent')));
}

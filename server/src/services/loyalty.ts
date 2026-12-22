import { and, desc, eq } from 'drizzle-orm';
import type { LoyaltyAccount, PointsEntryKind } from '../../../src/app/core/models';
import type { Db } from '../db/client';
import { pointsEntries } from '../db/schema';

export const WELCOME_BONUS = 100;

/** The account is derived from the ledger: nothing to keep in sync. */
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

/** Moves a booking's pending points into the balance. */
export async function creditBooking(db: Db, bookingId: string) {
  await db
    .update(pointsEntries)
    .set({ kind: 'earned' })
    .where(and(eq(pointsEntries.bookingId, bookingId), eq(pointsEntries.kind, 'pending')));
}

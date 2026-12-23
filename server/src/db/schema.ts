import { sql } from 'drizzle-orm';
import { date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { AmenityId, Host, RatingBreakdown } from '../../../src/app/core/models';

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  phone: text('phone').notNull().unique(),
  name: text('name').notNull().default(''),
  /** 'guest' | 'admin' — every user can host; admins moderate listings. */
  role: text('role').notNull().default('guest'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const otpCodes = pgTable('otp_codes', {
  phone: text('phone').primaryKey(),
  codeHash: text('code_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  attempts: integer('attempts').notNull().default(0),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Listing content that is shown but never queried on. */
export interface DachaContent {
  name: string;
  village: string;
  description: string;
  photos: string[];
  photosTotal: number;
  bedrooms: number;
  beds: number;
  baths: number;
  areaM2: number;
  deposit: number;
  checkInTime: string;
  checkOutTime: string;
  amenities: AmenityId[];
  rules: string[];
  host: Host;
  verified: boolean;
  rating: number;
  reviewsCount: number;
  ratings: RatingBreakdown;
  rejectReason?: string;
}

export const dachas = pgTable(
  'dachas',
  {
    id: text('id').primaryKey(),
    ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'set null' }),
    /** 'review' | 'published' | 'paused' | 'rejected' | 'deleted' */
    status: text('status').notNull().default('review'),
    region: text('region').notNull(),
    type: text('type').notNull(),
    maxGuests: integer('max_guests').notNull(),
    pricePerNight: integer('price_per_night').notNull(),
    weekendPrice: integer('weekend_price').notNull(),
    minNights: integer('min_nights').notNull().default(1),
    content: jsonb('content').$type<DachaContent>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('dachas_status_idx').on(t.status), index('dachas_owner_idx').on(t.ownerId)],
);

/** Days a host closed by hand. */
export const blocks = pgTable(
  'blocks',
  {
    dachaId: text('dacha_id').notNull().references(() => dachas.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.dachaId, t.day] })],
);

export const bookings = pgTable(
  'bookings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id),
    dachaId: text('dacha_id').notNull().references(() => dachas.id),
    checkIn: date('check_in', { mode: 'string' }).notNull(),
    checkOut: date('check_out', { mode: 'string' }).notNull(),
    nights: integer('nights').notNull(),
    guests: integer('guests').notNull(),
    subtotal: integer('subtotal').notNull(),
    pointsUsed: integer('points_used').notNull(),
    paid: integer('paid').notNull(),
    pointsEarned: integer('points_earned').notNull(),
    paymentMethod: text('payment_method').notNull(),
    paymentRef: text('payment_ref'),
    /** 'pending' (paid, upcoming) | 'completed' (guest arrived) | 'cancelled' */
    status: text('status').notNull().default('pending'),
    arrivedAt: timestamp('arrived_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('bookings_dacha_idx').on(t.dachaId, t.checkIn), index('bookings_user_idx').on(t.userId)],
);

/** Loyalty ledger; the account is derived from it. */
export const pointsEntries = pgTable(
  'points_entries',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id').notNull().references(() => users.id),
    /** 'bonus' | 'earned' | 'spent' | 'pending' */
    kind: text('kind').notNull(),
    points: integer('points').notNull(),
    title: text('title').notNull(),
    bookingId: uuid('booking_id').references(() => bookings.id),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('points_user_idx').on(t.userId)],
);

export const favorites = pgTable(
  'favorites',
  {
    userId: uuid('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    dachaId: text('dacha_id').notNull().references(() => dachas.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().default(sql`now()`),
  },
  (t) => [primaryKey({ columns: [t.userId, t.dachaId] })],
);

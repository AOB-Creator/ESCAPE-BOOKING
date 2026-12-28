import type { GuestType, HouseRules } from '../../../src/app/core/guest-types';
import { sql } from 'drizzle-orm';
import { date, index, integer, jsonb, pgTable, primaryKey, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { AmenityId, Host, RatingBreakdown, LatLng } from '../../../src/app/core/models';

export const users = pgTable('users', {
  id: uuid('id').primaryKey().defaultRandom(),
  phone: text('phone').notNull().unique(),
  name: text('name').notNull().default(''),
  /** 'guest' | 'admin' — every user can host; admins moderate listings. */
  role: text('role').notNull().default('guest'),
  /** Guest terms and privacy policy: when and which version was accepted at sign-in. */
  termsAcceptedAt: timestamp('terms_accepted_at', { withTimezone: true }),
  termsVersion: text('terms_version'),
  /** Host agency offer, accepted with the first listing. */
  hostTermsAcceptedAt: timestamp('host_terms_accepted_at', { withTimezone: true }),
  hostTermsVersion: text('host_terms_version'),
  /** "Asoschi uy egasi": lower fee until then (set when the first listing goes live). */
  founderUntil: timestamp('founder_until', { withTimezone: true }),
  /** Telegram user id, once they signed in through the bot. */
  telegramId: text('telegram_id'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const otpCodes = pgTable('otp_codes', {
  phone: text('phone').primaryKey(),
  codeHash: text('code_hash').notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  attempts: integer('attempts').notNull().default(0),
  sentAt: timestamp('sent_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Telegram login in progress: the site polls it by token until the bot gets the guest's contact. */
export const tgLogins = pgTable('tg_logins', {
  /** sha256 of the token in the t.me start link (the link itself is never stored). */
  tokenHash: text('token_hash').primaryKey(),
  /** Telegram chat that opened the link. */
  chatId: text('chat_id'),
  /** Set when the guest shares their own contact. */
  phone: text('phone'),
  firstName: text('first_name'),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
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
  /** ISO date → percent off. */
  deals?: Record<string, number>;
  /** ISO date → special nightly price, so‘m. */
  prices?: Record<string, number>;
  host: Host;
  verified: boolean;
  rating: number;
  reviewsCount: number;
  ratings: RatingBreakdown;
  rejectReason?: string;
  location?: LatLng;
  /** Contact numbers, host first. Private. */
  phones?: string[];
  guestTypes?: GuestType[];
  houseRules?: HouseRules;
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
    /** Who is coming (core/guest-types.ts). */
    guestType: text('guest_type'),
    /** Our fee in basis points, fixed when the booking is placed (1000 = 10%). */
    commissionBp: integer('commission_bp').notNull().default(1000),
    pointsUsed: integer('points_used').notNull(),
    paid: integer('paid').notNull(),
    pointsEarned: integer('points_earned').notNull(),
    paymentMethod: text('payment_method').notNull(),
    paymentRef: text('payment_ref'),
    /** see BookingStatus: awaiting_payment → pending → completed; expired; cancelled */
    status: text('status').notNull().default('awaiting_payment'),
    /** Dates are held for payment until then. */
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    arrivedAt: timestamp('arrived_at', { withTimezone: true }),
    /** 4 digits only the guest sees; the host enters it to confirm arrival. */
    arrivalCode: text('arrival_code'),
    /** Wrong codes the host entered; locked after ARRIVAL_CODE_TRIES. */
    arrivalTries: integer('arrival_tries').notNull().default(0),
    /** "Muammo bor": the guest's report freezes the payout until Escape resolves it. */
    problemKind: text('problem_kind'),
    problemText: text('problem_text'),
    problemAt: timestamp('problem_at', { withTimezone: true }),
    /** 'released' | 'refunded' once resolved */
    problemResolution: text('problem_resolution'),
    cancelledAt: timestamp('cancelled_at', { withTimezone: true }),
    /** 'guest' | 'host' | 'admin' */
    cancelledBy: text('cancelled_by'),
    cancelReason: text('cancel_reason'),
    /** Amount returned to the guest on cancellation. */
    refund: integer('refund'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('bookings_dacha_idx').on(t.dachaId, t.checkIn), index('bookings_user_idx').on(t.userId)],
);

/** One review per completed booking. */
export const reviews = pgTable(
  'reviews',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id').notNull().unique().references(() => bookings.id),
    dachaId: text('dacha_id').notNull().references(() => dachas.id),
    userId: uuid('user_id').notNull().references(() => users.id),
    cleanliness: integer('cleanliness').notNull(),
    communication: integer('communication').notNull(),
    location: integer('location').notNull(),
    value: integer('value').notNull(),
    text: text('text').notNull().default(''),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('reviews_dacha_idx').on(t.dachaId, t.createdAt)],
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

export const payments = pgTable(
  'payments',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id').notNull().references(() => bookings.id),
    provider: text('provider').notNull(),
    method: text('method').notNull(),
    amount: integer('amount').notNull(),
    /** 'created' | 'paid' | 'failed' | 'expired' | 'refunding' | 'refunded' | 'partially_refunded' */
    status: text('status').notNull().default('created'),
    /** Amount to return (set when status becomes 'refunding'). */
    refundAmount: integer('refund_amount').notNull().default(0),
    /** Last refund failure; retried while status is 'refunding'. */
    refundError: text('refund_error'),
    /** The provider's transaction id. */
    providerRef: text('provider_ref').unique(),
    checkoutUrl: text('checkout_url'),
    /** Last webhook body, for support and reconciliation. */
    lastEvent: jsonb('last_event'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    paidAt: timestamp('paid_at', { withTimezone: true }),
  },
  (t) => [index('payments_booking_idx').on(t.bookingId)],
);

/**
 * How a paid booking is divided. The host's part is released (deferred
 * split) once the guest arrives; the platform part is our fee.
 */
export const paymentSplits = pgTable(
  'payment_splits',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    paymentId: uuid('payment_id').notNull().references(() => payments.id),
    /** 'host' | 'platform' */
    recipient: text('recipient').notNull(),
    hostId: uuid('host_id').references(() => users.id),
    amount: integer('amount').notNull(),
    /** 'held' | 'released' | 'cancelled' */
    status: text('status').notNull().default('held'),
    releasedAt: timestamp('released_at', { withTimezone: true }),
    error: text('error'),
  },
  (t) => [index('splits_payment_idx').on(t.paymentId)],
);

/** One spin of the prize wheel per paid booking (see core/prize-wheel). */
export const prizeSpins = pgTable(
  'prize_spins',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    bookingId: uuid('booking_id').notNull().unique().references(() => bookings.id),
    userId: uuid('user_id').notNull().references(() => users.id),
    hostId: uuid('host_id').references(() => users.id),
    prizeId: text('prize_id').notNull(),
    /** 'item' | 'points' | 'none' */
    kind: text('kind').notNull(),
    title: text('title').notNull(),
    /** What it costs us, so'm. */
    cost: integer('cost').notNull(),
    /** 'won' | 'delivered' | 'cancelled' */
    status: text('status').notNull().default('won'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('prize_spins_month_idx').on(t.createdAt)],
);

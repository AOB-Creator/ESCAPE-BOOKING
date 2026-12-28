import type { GuestType } from '../guest-types';
import type { ProblemKind } from '../arrival';
import {
  AdminAnalytics,
  AdminBooking,
  AdminListing,
  AdminStats,
  Booking,
  Dacha,
  DateRange,
  HostBooking,
  ListingStatus,
  LoyaltyAccount,
  PaymentMethod,
  Review,
  ReviewInput,
  User,
  BookingPrize, HostTerms } from '../models';

/**
 * Data-access contracts. UI and stores depend only on these abstract
 * classes (used as DI tokens). `local-adapters.ts` keeps everything in the
 * browser (demo); `http-adapters.ts` talks to our server (`/server`).
 * Methods reject with an `Error` whose message can be shown to the user.
 */

export interface TelegramPoll {
  pending: boolean;
  opened?: boolean;
  phone?: string;
  user: User | null;
  error?: string;
}

export abstract class AuthRepository {
  /** Sends an SMS code. Resolves with a hint only in the prototype. */
  abstract requestCode(phone: string): Promise<{ demoCode?: string }>;
  /** Verifies the code; `user` is `null` while the account still needs a name. */
  abstract verifyCode(phone: string, code: string): Promise<{ ok: boolean; user: User | null; error?: string }>;
  /** Sign-in ways the site can offer besides SMS. */
  abstract loginOptions(): Promise<{ telegram: boolean }>;
  /** Starts a Telegram login: open `link`, then poll with `token`. Consent was given on the login page. */
  abstract startTelegram(): Promise<{ token: string; link: string }>;
  /**
   * Polls a Telegram login. `pending` until the guest shares their contact with the bot
   * (`opened` once they opened it); then like verifyCode, with the confirmed phone.
   */
  abstract pollTelegram(token: string): Promise<TelegramPoll>;
  abstract register(phone: string, name: string): Promise<User>;
  abstract updateUser(user: User): Promise<User>;
  abstract currentUser(): User | null;
  /** Re-reads the signed-in user (role or name may have changed elsewhere). */
  abstract refresh(): Promise<User | null>;
  abstract signOut(): void;
}

export abstract class DachaRepository {
  abstract list(): Promise<Dacha[]>;
  abstract get(id: string): Promise<Dacha | undefined>;
  /** Booked or host-blocked dates for every dacha. */
  abstract busy(): Promise<Record<string, DateRange[]>>;
  /** Latest guest reviews, newest first. */
  abstract reviews(id: string): Promise<Review[]>;
}

/** Host cabinet: listings, calendar blocks and incoming bookings. */
export abstract class HostRepository {
  abstract listings(ownerId: string): Promise<Dacha[]>;
  /** New listings start in review. */
  /** `acceptOffer`: the host accepted the agency offer (needed once, with the first listing). */
  abstract create(dacha: Dacha, acceptOffer?: boolean): Promise<Dacha>;
  abstract update(dacha: Dacha): Promise<Dacha>;
  abstract setStatus(id: string, status: ListingStatus): Promise<Dacha>;
  /** Stores a compressed photo (data URL) and returns the URL to keep in the listing. */
  abstract uploadPhoto(dataUrl: string): Promise<string>;
  abstract remove(id: string): Promise<void>;
  /** Days (ISO) the host closed by hand. */
  abstract blocks(dachaId: string): Promise<string[]>;
  abstract setBlocks(dachaId: string, days: string[]): Promise<void>;
  /** Replaces the listing's discounts (ISO date → percent off). */
  abstract setDeals(dachaId: string, deals: Record<string, number>): Promise<Dacha>;
  /** Special (holiday) nightly prices: ISO date → so‘m. */
  abstract setPrices(dachaId: string, prices: Record<string, number>): Promise<Dacha>;
  abstract bookings(dachaIds: string[]): Promise<HostBooking[]>;
  /** The host's fee rate ("Asoschi uy egasi" or standard). */
  abstract terms(ownerId: string): Promise<HostTerms>;
  /** Host confirms the guest arrived with the guest's arrival code: this releases the payout and points. */
  abstract confirmArrival(bookingId: string, code: string): Promise<void>;
  /** Host cancels a paid booking: the guest gets everything back. */
  abstract cancelBooking(bookingId: string, reason: string): Promise<CancelResult>;
}

export interface CancelResult {
  booking: Booking;
  refund: number;
}

export interface BookingRequest {
  dachaId: string;
  checkIn: string;
  checkOut: string;
  guests: number;
  guestType?: GuestType;
  usePoints: boolean;
  paymentMethod: PaymentMethod;
}

/**
 * Bookings are priced, paid and given their points by the data source
 * (our server), never by the browser.
 */
export interface SpinResult {
  prize: BookingPrize;
  /** Wheel segment to stop on. */
  segment: number;
}

export abstract class BookingRepository {
  /** Also completes stays whose guest has arrived. */
  abstract list(userId: string): Promise<Booking[]>;
  abstract create(userId: string, req: BookingRequest): Promise<Booking>;
  /** Demo only: mark the guest as arrived without the host. */
  abstract demoArrive(booking: Booking): Promise<void>;
  /** Prize wheel: one spin per paid booking; the result comes from the server. */
  abstract spin(booking: Booking): Promise<SpinResult>;
  /** Guest cancels; money back by the cancellation policy. */
  abstract cancel(booking: Booking): Promise<CancelResult>;
  /** Review of a completed stay; once per booking. */
  abstract review(booking: Booking, input: ReviewInput): Promise<void>;
  /** "Muammo bor": freezes the host's payout until Escape decides. */
  abstract reportProblem(booking: Booking, kind: ProblemKind, text: string): Promise<Booking>;
}

export abstract class LoyaltyRepository {
  abstract get(userId: string): Promise<LoyaltyAccount>;
}

export abstract class FavoritesRepository {
  abstract list(userId: string): Promise<string[]>;
  abstract save(userId: string, ids: string[]): Promise<void>;
}

/** Moderation and overview for our team. */
export abstract class AdminRepository {
  abstract stats(): Promise<AdminStats>;
  abstract listings(status: ListingStatus): Promise<AdminListing[]>;
  /** Publishes the listing; `verified` adds the “Tekshirilgan” badge. */
  abstract approve(id: string, verified: boolean): Promise<void>;
  /** Rejects a listing in review or takes a live one down; the host sees the reason. */
  abstract reject(id: string, reason: string): Promise<void>;
  abstract bookings(): Promise<AdminBooking[]>;
  /** Decides a guest's report: pay the host as booked, or refund the guest in full. */
  abstract resolveProblem(bookingId: string, decision: 'released' | 'refunded', note: string): Promise<void>;
  abstract analytics(days: number): Promise<AdminAnalytics>;
}

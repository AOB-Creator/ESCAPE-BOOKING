import { Booking, Dacha, DateRange, HostBooking, LoyaltyAccount, PaymentMethod, User } from '../models';

/**
 * Data-access contracts. UI and stores depend only on these abstract
 * classes (used as DI tokens). The prototype binds them to local
 * adapters in `local-adapters.ts`; production binds them to HTTP
 * adapters for our backend (listings, host calendars) and payment providers.
 */

export abstract class AuthRepository {
  /** Sends an SMS code. Resolves with a hint only in the prototype. */
  abstract requestCode(phone: string): Promise<{ demoCode?: string }>;
  /** Verifies the code; returns the user or `null` for a new phone number. */
  abstract verifyCode(phone: string, code: string): Promise<{ ok: boolean; user: User | null }>;
  abstract register(phone: string, name: string): Promise<User>;
  abstract updateUser(user: User): Promise<User>;
  abstract currentUser(): User | null;
  abstract signOut(): void;
}

export abstract class DachaRepository {
  abstract list(): Promise<Dacha[]>;
  abstract get(id: string): Promise<Dacha | undefined>;
  /** Booked or host-blocked dates for every dacha. */
  abstract busy(): Promise<Record<string, DateRange[]>>;
}

/** Host cabinet: listings, calendar blocks and incoming bookings. */
export abstract class HostRepository {
  abstract listings(ownerId: string): Promise<Dacha[]>;
  /** Creates or updates a listing. Rejects with a readable message. */
  abstract save(dacha: Dacha): Promise<Dacha>;
  abstract remove(id: string): Promise<void>;
  /** Days (ISO) the host closed by hand. */
  abstract blocks(dachaId: string): Promise<string[]>;
  abstract setBlocks(dachaId: string, days: string[]): Promise<void>;
  abstract bookings(dachaIds: string[]): Promise<HostBooking[]>;
  /** Host confirms the guest arrived — this releases the guest's points. */
  abstract confirmArrival(bookingId: string): Promise<void>;
}

export type NewBooking = Omit<Booking, 'id' | 'status' | 'createdAt'>;

export abstract class BookingRepository {
  abstract list(userId: string): Promise<Booking[]>;
  abstract create(booking: NewBooking): Promise<Booking>;
  abstract update(booking: Booking): Promise<Booking>;
}

/**
 * Whether the guest has arrived (confirmed by the host). Points stay
 * pending until then.
 */
export abstract class StayStatusSource {
  abstract isCheckedIn(booking: Booking): Promise<boolean>;
}

export abstract class LoyaltyRepository {
  abstract get(userId: string): Promise<LoyaltyAccount>;
  abstract save(userId: string, account: LoyaltyAccount): Promise<void>;
}

export abstract class FavoritesRepository {
  abstract list(userId: string): Promise<string[]>;
  abstract save(userId: string, ids: string[]): Promise<void>;
}

export interface PaymentResult {
  ok: boolean;
  transactionId?: string;
  error?: string;
}

export abstract class PaymentGateway {
  abstract pay(method: PaymentMethod, amount: number, reference: string): Promise<PaymentResult>;
}

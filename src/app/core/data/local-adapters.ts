import { Injectable, Provider } from '@angular/core';
import { Booking, Dacha, DateRange, HostBooking, LoyaltyAccount, PaymentMethod, User } from '../models';
import { addDays, parseIso, todayIso, uid } from '../util/format';
import { DACHAS } from './mock-data';
import {
  AuthRepository,
  BookingRepository,
  FavoritesRepository,
  HostRepository,
  DachaRepository,
  LoyaltyRepository,
  NewBooking,
  PaymentGateway,
  PaymentResult,
  StayStatusSource,
} from './repositories';

/** Prototype-only: everything lives in localStorage. */
const PREFIX = 'escape.';
const DEMO_CODE = '1234';
const latency = (ms = 250) => new Promise<void>((r) => setTimeout(r, ms));

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    /* storage unavailable — prototype keeps working in memory */
  }
}

@Injectable()
export class LocalAuthRepository extends AuthRepository {
  async requestCode(phone: string) {
    await latency();
    return { demoCode: DEMO_CODE, phone };
  }

  async verifyCode(phone: string, code: string) {
    await latency();
    if (code !== DEMO_CODE) return { ok: false, user: null };
    const user = read<User[]>('users', []).find((u) => u.phone === phone) ?? null;
    if (user) write('session', user.id);
    return { ok: true, user };
  }

  async register(phone: string, name: string) {
    await latency(150);
    const user: User = { id: uid('u_'), phone, name, createdAt: new Date().toISOString() };
    write('users', [...read<User[]>('users', []), user]);
    write('session', user.id);
    return user;
  }

  async updateUser(user: User) {
    write('users', read<User[]>('users', []).map((u) => (u.id === user.id ? user : u)));
    return user;
  }

  currentUser() {
    const id = read<string | null>('session', null);
    return read<User[]>('users', []).find((u) => u.id === id) ?? null;
  }

  signOut() {
    write('session', null);
  }
}

/** Listings created in the host cabinet (all hosts in this browser). */
const hostListings = () => read<Dacha[]>('host.listings', []);

/** Every booking stored in this browser, across users. */
function allBookings(): Booking[] {
  const out: Booking[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(PREFIX + 'bookings.')) out.push(...read<Booking[]>(key.slice(PREFIX.length), []));
  }
  return out;
}

@Injectable()
export class LocalDachaRepository extends DachaRepository {
  async list() {
    return [...DACHAS, ...hostListings().filter((d) => d.status === 'published')];
  }
  async get(id: string) {
    return (await this.list()).find((h) => h.id === id);
  }

  /** Demo host blocks plus every booking stored in this browser. */
  async busy() {
    const map: Record<string, DateRange[]> = {};
    const add = (id: string, r: DateRange) => (map[id] ??= []).push(r);
    const today = todayIso();
    const friday = addDays(today, (5 - parseIso(today).getDay() + 7) % 7 || 7);
    DACHAS.forEach((d, i) => {
      // Every third dacha is already taken on one of the coming weekends.
      if (i % 3 === 1) add(d.id, { from: addDays(friday, 7 * (i % 2)), to: addDays(friday, 7 * (i % 2) + 2) });
    });
    for (const b of allBookings()) {
      if (b.status !== 'cancelled') add(b.dachaId, { from: b.checkIn, to: b.checkOut });
    }
    for (const d of [...DACHAS, ...hostListings()]) {
      for (const day of read<string[]>('host.blocks.' + d.id, [])) add(d.id, { from: day, to: addDays(day, 1) });
    }
    return map;
  }
}

@Injectable()
export class LocalBookingRepository extends BookingRepository {
  async list(userId: string) {
    return read<Booking[]>('bookings.' + userId, []);
  }

  async create(data: NewBooking) {
    await latency(400);
    const booking: Booking = { ...data, id: uid('b_'), status: 'pending', createdAt: new Date().toISOString() };
    write('bookings.' + data.userId, [booking, ...(await this.list(data.userId))]);
    return booking;
  }

  async update(booking: Booking) {
    const all = await this.list(booking.userId);
    write('bookings.' + booking.userId, all.map((b) => (b.id === booking.id ? booking : b)));
    return booking;
  }
}

/**
 * Stand-in for the host's arrival confirmation: a guest counts as arrived
 * once the check-in date has come, or when marked manually in the demo.
 */
@Injectable()
export class LocalStayStatusSource extends StayStatusSource {
  async isCheckedIn(booking: Booking) {
    return booking.checkIn <= todayIso() || read<string[]>('demoCheckedIn', []).includes(booking.id);
  }

  /** Demo helper — not part of the contract. */
  markCheckedIn(bookingId: string) {
    write('demoCheckedIn', [...read<string[]>('demoCheckedIn', []), bookingId]);
  }
}

@Injectable()
export class LocalHostRepository extends HostRepository {
  async listings(ownerId: string) {
    return hostListings().filter((d) => d.ownerId === ownerId);
  }

  async save(dacha: Dacha) {
    await latency(300);
    const all = hostListings();
    const next = all.some((d) => d.id === dacha.id) ? all.map((d) => (d.id === dacha.id ? dacha : d)) : [dacha, ...all];
    try {
      localStorage.setItem(PREFIX + 'host.listings', JSON.stringify(next));
    } catch {
      throw new Error('Brauzer xotirasi to‘ldi. Rasmlar sonini kamaytiring');
    }
    return dacha;
  }

  async remove(id: string) {
    write('host.listings', hostListings().filter((d) => d.id !== id));
    write('host.blocks.' + id, []);
  }

  async blocks(dachaId: string) {
    return read<string[]>('host.blocks.' + dachaId, []);
  }

  async setBlocks(dachaId: string, days: string[]) {
    write('host.blocks.' + dachaId, [...new Set(days)].sort());
  }

  async bookings(dachaIds: string[]): Promise<HostBooking[]> {
    const users = read<User[]>('users', []);
    const arrived = read<string[]>('demoCheckedIn', []);
    return allBookings()
      .filter((b) => dachaIds.includes(b.dachaId) && b.status !== 'cancelled')
      .sort((a, b) => a.checkIn.localeCompare(b.checkIn))
      .map((booking) => {
        const guest = users.find((u) => u.id === booking.userId);
        return {
          booking,
          guestName: guest?.name ?? 'Mehmon',
          guestPhone: guest?.phone ?? '',
          arrived: booking.status === 'completed' || arrived.includes(booking.id),
        };
      });
  }

  async confirmArrival(bookingId: string) {
    write('demoCheckedIn', [...new Set([...read<string[]>('demoCheckedIn', []), bookingId])]);
  }
}

@Injectable()
export class LocalLoyaltyRepository extends LoyaltyRepository {
  async get(userId: string): Promise<LoyaltyAccount> {
    return read<LoyaltyAccount | null>('loyalty.' + userId, null) ?? this.welcome(userId);
  }

  async save(userId: string, account: LoyaltyAccount) {
    write('loyalty.' + userId, account);
  }

  private welcome(userId: string): LoyaltyAccount {
    const account: LoyaltyAccount = {
      balance: 100,
      pending: 0,
      lifetime: 100,
      history: [{ id: uid('p_'), kind: 'bonus', points: 100, title: 'Xush kelibsiz bonusi', date: new Date().toISOString() }],
    };
    write('loyalty.' + userId, account);
    return account;
  }
}

@Injectable()
export class LocalFavoritesRepository extends FavoritesRepository {
  async list(userId: string) {
    return read<string[]>('favorites.' + userId, []);
  }
  async save(userId: string, ids: string[]) {
    write('favorites.' + userId, ids);
  }
}

/** Simulates Payme / Click / Uzum / card checkout. */
@Injectable()
export class FakePaymentGateway extends PaymentGateway {
  async pay(_method: PaymentMethod, amount: number): Promise<PaymentResult> {
    await latency(700);
    return amount >= 0 ? { ok: true, transactionId: uid('tx_') } : { ok: false, error: 'Noto‘g‘ri summa' };
  }
}

export const LOCAL_DATA_PROVIDERS: Provider[] = [
  { provide: AuthRepository, useClass: LocalAuthRepository },
  { provide: DachaRepository, useClass: LocalDachaRepository },
  { provide: BookingRepository, useClass: LocalBookingRepository },
  LocalStayStatusSource,
  { provide: StayStatusSource, useExisting: LocalStayStatusSource },
  { provide: LoyaltyRepository, useClass: LocalLoyaltyRepository },
  { provide: FavoritesRepository, useClass: LocalFavoritesRepository },
  { provide: HostRepository, useClass: LocalHostRepository },
  { provide: PaymentGateway, useClass: FakePaymentGateway },
];

import { Injectable, Provider } from '@angular/core';
import { priceBreakdown } from '../loyalty';
import { Booking, Dacha, DateRange, HostBooking, ListingStatus, LoyaltyAccount, PointsEntry, User } from '../models';
import { isFree, stayQuote } from '../pricing';
import { addDays, parseIso, todayIso, uid } from '../util/format';
import { DACHAS } from './mock-data';
import {
  AuthRepository,
  BookingRepository,
  BookingRequest,
  DachaRepository,
  FavoritesRepository,
  HostRepository,
  LoyaltyRepository,
} from './repositories';

/** Demo mode: everything lives in this browser's localStorage. */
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

/** Points ledger kept per user (demo). */
function loyaltyOf(userId: string): LoyaltyAccount {
  const saved = read<LoyaltyAccount | null>('loyalty.' + userId, null);
  if (saved) return saved;
  const account: LoyaltyAccount = {
    balance: 100,
    pending: 0,
    lifetime: 100,
    history: [{ id: uid('p_'), kind: 'bonus', points: 100, title: 'Xush kelibsiz bonusi', date: new Date().toISOString() }],
  };
  write('loyalty.' + userId, account);
  return account;
}

function addEntry(userId: string, kind: PointsEntry['kind'], points: number, title: string, bookingId: string) {
  if (points <= 0) return;
  const a = loyaltyOf(userId);
  const entry: PointsEntry = { id: uid('p_'), kind, points, title, bookingId, date: new Date().toISOString() };
  write('loyalty.' + userId, {
    ...a,
    balance: a.balance - (kind === 'spent' ? points : 0),
    pending: a.pending + (kind === 'pending' ? points : 0),
    history: [entry, ...a.history],
  });
}

/** Moves a booking's pending points into the balance. */
function creditPoints(userId: string, bookingId: string) {
  const a = loyaltyOf(userId);
  const entry = a.history.find((e) => e.bookingId === bookingId && e.kind === 'pending');
  if (!entry) return;
  write('loyalty.' + userId, {
    balance: a.balance + entry.points,
    pending: a.pending - entry.points,
    lifetime: a.lifetime + entry.points,
    history: a.history.map((e) => (e === entry ? { ...e, kind: 'earned', date: new Date().toISOString() } : e)),
  });
}

const arrivedIds = () => read<string[]>('demoCheckedIn', []);

@Injectable()
export class LocalBookingRepository extends BookingRepository {
  private dachas = new LocalDachaRepository();

  /** A guest counts as arrived once check-in day comes or the host confirms. */
  async list(userId: string) {
    const arrived = arrivedIds();
    const list = read<Booking[]>('bookings.' + userId, []);
    let changed = false;
    const next = list.map((b) => {
      if (b.status !== 'pending' || (b.checkIn > todayIso() && !arrived.includes(b.id))) return b;
      changed = true;
      creditPoints(userId, b.id);
      return { ...b, status: 'completed' as const };
    });
    if (changed) write('bookings.' + userId, next);
    return next;
  }

  async create(userId: string, req: BookingRequest) {
    await latency(700);
    const dacha = await this.dachas.get(req.dachaId);
    if (!dacha) throw new Error('Dacha topilmadi');
    const quote = stayQuote(dacha, req.checkIn, req.checkOut);
    if (quote.nights < 1) throw new Error('Sanalarni tekshiring');
    if (quote.tooShort) throw new Error(`Kamida ${dacha.minNights} kecha bron qilinadi`);
    if (req.guests > dacha.maxGuests) throw new Error(`Ko‘pi bilan ${dacha.maxGuests} mehmon`);
    if (!isFree((await this.dachas.busy())[dacha.id], req.checkIn, req.checkOut)) {
      throw new Error('Bu sanalarda dacha band. Boshqa sanani tanlang');
    }
    const price = priceBreakdown(quote.subtotal, loyaltyOf(userId).balance, req.usePoints);
    const booking: Booking = {
      id: uid('b_'),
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
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    write('bookings.' + userId, [booking, ...read<Booking[]>('bookings.' + userId, [])]);
    addEntry(userId, 'spent', price.pointsUsed, dacha.name, booking.id);
    addEntry(userId, 'pending', price.pointsEarned, dacha.name, booking.id);
    return booking;
  }

  async demoArrive(b: Booking) {
    write('demoCheckedIn', [...new Set([...arrivedIds(), b.id])]);
  }
}

@Injectable()
export class LocalHostRepository extends HostRepository {
  async listings(ownerId: string) {
    return hostListings().filter((d) => d.ownerId === ownerId);
  }

  async create(dacha: Dacha) {
    return this.put({ ...dacha, status: 'review' });
  }

  async update(dacha: Dacha) {
    const prev = hostListings().find((d) => d.id === dacha.id);
    return this.put({ ...dacha, status: prev?.status ?? 'review' });
  }

  /** Demo: the host may approve their own listing. */
  async setStatus(id: string, status: ListingStatus) {
    const d = hostListings().find((x) => x.id === id);
    if (!d) throw new Error('E’lon topilmadi');
    return this.put({ ...d, status });
  }

  async uploadPhoto(dataUrl: string) {
    return dataUrl;
  }

  private async put(dacha: Dacha) {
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
    const arrived = arrivedIds();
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

  /** Marks arrival; the guest's points are credited on their next load. */
  async confirmArrival(bookingId: string) {
    write('demoCheckedIn', [...new Set([...arrivedIds(), bookingId])]);
  }
}

@Injectable()
export class LocalLoyaltyRepository extends LoyaltyRepository {
  async get(userId: string): Promise<LoyaltyAccount> {
    return loyaltyOf(userId);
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

export const LOCAL_DATA_PROVIDERS: Provider[] = [
  { provide: AuthRepository, useClass: LocalAuthRepository },
  { provide: DachaRepository, useClass: LocalDachaRepository },
  { provide: BookingRepository, useClass: LocalBookingRepository },
  { provide: LoyaltyRepository, useClass: LocalLoyaltyRepository },
  { provide: FavoritesRepository, useClass: LocalFavoritesRepository },
  { provide: HostRepository, useClass: LocalHostRepository },
];

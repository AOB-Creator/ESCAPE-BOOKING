import { acceptsGuestType, guestTypeLabel } from '../guest-types';
import { REVIEW_WINDOW_DAYS, addToAggregate, average } from '../reviews';
import { fuzzPoint } from '../geo';
import { buildAnalytics } from '../analytics';
import { Injectable, Provider } from '@angular/core';
import { WELCOME_BONUS, priceBreakdown } from '../loyalty';
import {
  AdminAnalytics,
  AdminBooking,
  AnalyticsBooking,
  AdminListing,
  AdminStats,
  Booking,
  BookingPrize,
  Dacha,
  DateRange,
  HostBooking,
  ListingStatus,
  LoyaltyAccount,
  PointsEntry,
  PrizeStats,
  PrizeStatus,
  Review,
  ReviewInput,
  User, HostTerms } from '../models';
import { guestCancelQuote, hostCancelQuote } from '../cancellation';
import { FOUNDER_HOSTS, commissionFor, feeOf, founderUntilFrom, hostPayout, cleanDeals, cleanPrices, rateOf } from '../pricing';
import { isFree, stayQuote } from '../pricing';
import { addDays, parseIso, todayIso, uid } from '../util/format';
import { ARRIVAL_CODE_TRIES, PROBLEM_TEXT_MIN, type ProblemKind } from '../arrival';
import { DACHAS } from './mock-data';
import { SpinLimits, drawPrize, segmentFor, spinBudget } from '../prize-wheel';
import {
  AdminRepository,
  AuthRepository,
  BookingRepository,
  BookingRequest,
  CancelResult,
  DachaRepository,
  FavoritesRepository,
  HostRepository,
  LoyaltyRepository,
  TelegramPoll,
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

/** Phone the demo Telegram login "confirms" (the demo account). */
const DEMO_TG_PHONE = '901115533';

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

  async loginOptions() {
    return { telegram: true };
  }

  /** Demo: no real bot; the third poll "confirms" the demo phone. */
  private tgPolls = 0;
  async startTelegram() {
    await latency();
    this.tgPolls = 0;
    return { token: 'demo', link: '' };
  }

  async pollTelegram(_token: string): Promise<TelegramPoll> {
    await latency(100);
    if (++this.tgPolls < 3) return { pending: true, opened: this.tgPolls > 1, user: null };
    const phone = '+998' + DEMO_TG_PHONE;
    const user = read<User[]>('users', []).find((u) => u.phone === phone) ?? null;
    if (user) write('session', user.id);
    return { pending: false, phone, user };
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

  async refresh() {
    return this.currentUser();
  }

  signOut() {
    write('session', null);
  }
}

/** Listings created in the host cabinet (all hosts in this browser). */
const hostListings = () => read<Dacha[]>('host.listings', []);

/** "Asoschi uy egasi" (demo): owner id → end of the lower fee. */
const founders = () => read<Record<string, string>>('founders', {});
function grantFounder(ownerId?: string) {
  const all = founders();
  if (!ownerId || all[ownerId] || Object.keys(all).length >= FOUNDER_HOSTS) return;
  write('founders', { ...all, [ownerId]: founderUntilFrom().toISOString() });
}

/** Moderation changes to the starter dachas (demo admin). */
type SeedOverride = Pick<Dacha, 'status' | 'rejectReason' | 'verified'>;
const seedOverrides = () => read<Record<string, SeedOverride>>('admin.seed', {});

/** Starter dachas with moderation applied. */
function seedDachas(): Dacha[] {
  const o = seedOverrides();
  return DACHAS.map((d) => ({ ...d, status: 'published' as ListingStatus, ...o[d.id] }));
}

/** Every listing in this browser, whatever its status. */
const everyListing = () => [...seedDachas(), ...hostListings()].map(withLocalReviews);

/** Reviews written in this browser (demo). */
type StoredReview = Review & { bookingId: string; dachaId: string };
const storedReviews = () => read<StoredReview[]>('reviews', []);

/** Folds reviews written in this browser into a listing's scores. */
function withLocalReviews(d: Dacha): Dacha {
  return storedReviews()
    .filter((r) => r.dachaId === d.id)
    .reduce((acc, r) => ({ ...acc, ...addToAggregate(acc, r.scores) }), d);
}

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
    // Same as the server: guests who have not booked see an approximate point.
    return everyListing()
      .filter((d) => d.status === 'published')
      .map((d) => (d.location ? { ...d, location: fuzzPoint(d.id, d.location) } : d));
  }
  async get(id: string) {
    return (await this.list()).find((h) => h.id === id);
  }

  async reviews(id: string): Promise<Review[]> {
    await latency(150);
    return storedReviews()
      .filter((r) => r.dachaId === id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(({ bookingId: _b, dachaId: _d, ...r }) => r);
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

/** Cashback wallet kept per user (demo), in so'm. */
function loyaltyOf(userId: string): LoyaltyAccount {
  const stays = read<Booking[]>('bookings.' + userId, []).filter((b) => b.status === 'completed').length;
  const saved = read<LoyaltyAccount | null>('wallet.' + userId, null);
  if (saved) return { ...saved, stays };
  const account: LoyaltyAccount = {
    balance: WELCOME_BONUS,
    pending: 0,
    lifetime: WELCOME_BONUS,
    stays,
    history: [{ id: uid('p_'), kind: 'bonus', points: WELCOME_BONUS, title: 'Xush kelibsiz bonusi', date: new Date().toISOString() }],
  };
  write('wallet.' + userId, account);
  return account;
}

function addEntry(userId: string, kind: PointsEntry['kind'], points: number, title: string, bookingId: string) {
  if (points <= 0) return;
  const a = loyaltyOf(userId);
  const entry: PointsEntry = { id: uid('p_'), kind, points, title, bookingId, date: new Date().toISOString() };
  write('wallet.' + userId, {
    ...a,
    balance: a.balance - (kind === 'spent' ? points : 0),
    pending: a.pending + (kind === 'pending' ? points : 0),
    history: [entry, ...a.history],
  });
}

/** Moves a booking's pending points (cashback, wheel bonus) into the balance. */
function creditPoints(userId: string, bookingId: string) {
  const a = loyaltyOf(userId);
  const due = a.history.filter((e) => e.bookingId === bookingId && e.kind === 'pending');
  if (!due.length) return;
  const sum = due.reduce((s, e) => s + e.points, 0);
  write('wallet.' + userId, {
    ...a,
    balance: a.balance + sum,
    pending: a.pending - sum,
    lifetime: a.lifetime + sum,
    history: a.history.map((e) => (due.includes(e) ? { ...e, kind: 'earned', date: new Date().toISOString() } : e)),
  });
}

/* ── Prize wheel (demo): same rules as the server, see core/prize-wheel ── */
interface StoredSpin {
  prize: BookingPrize;
  createdAt: string;
}
const spins = () => read<Record<string, StoredSpin>>('prizeSpins', {});
/** Demo: as if other guests' bookings this month had filled the pool (one browser has too few to show real prizes). */
const DEMO_POOL = 3_000_000;
const monthOf = (iso: string) => iso.slice(0, 7);

function setPrizeStatus(bookingId: string, status: PrizeStatus) {
  const all = spins();
  const s = all[bookingId];
  if (!s || s.prize.status !== 'won') return;
  write('prizeSpins', { ...all, [bookingId]: { ...s, prize: { ...s.prize, status } } });
}

function withPrize(b: Booking): Booking {
  const s = spins()[b.id];
  if (s) return { ...b, canSpin: false, prize: s.prize };
  return { ...b, canSpin: b.status === 'pending' };
}

function spinLimits(b: Booking): SpinLimits {
  const month = monthOf(new Date().toISOString());
  const all = spins();
  const paid = allBookings().filter((x) => (x.status === 'pending' || x.status === 'completed') && monthOf(x.createdAt) === month);
  const live = Object.values(all).filter((s) => monthOf(s.createdAt) === month && s.prize.status !== 'cancelled');
  const wonThisMonth: Record<string, number> = {};
  for (const s of live) if (s.prize.kind === 'item') wonThisMonth[s.prize.id] = (wonThisMonth[s.prize.id] ?? 0) + 1;
  return {
    subtotal: b.subtotal,
    platformShare: feeOf(b) - b.pointsUsed,
    commission: rateOf(b),
    poolLeft: DEMO_POOL + paid.reduce((s, x) => s + spinBudget(x.subtotal, rateOf(x)), 0) - live.reduce((s, x) => s + x.prize.cost, 0),
    wonThisMonth,
  };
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
      if (b.status !== 'pending' || (b.checkIn > todayIso() && !arrived.includes(b.id)) || (problemOpen(b) && !arrived.includes(b.id))) return b;
      changed = true;
      creditPoints(userId, b.id);
      return { ...b, status: 'completed' as const };
    });
    if (changed) write('bookings.' + userId, next);
    const all = everyListing();
    const places = new Map(all.map((d) => [d.id, d.location]));
    const phones = new Map(all.map((d) => [d.id, d.phones ?? []]));
    const stays = new Map(all.map((d) => [d.id, { name: d.name, photo: d.photos[0], village: d.village, region: d.region }]));
    const reviewed = new Set(storedReviews().map((r) => r.bookingId));
    return next.map((b) => {
      const location = b.status === 'pending' || b.status === 'completed' ? places.get(b.dachaId) : undefined;
      if (b.status === 'completed') setPrizeStatus(b.id, 'delivered');
      return {
        ...withPrize(b),
        arrivalCode: b.status === 'pending' && !arrived.includes(b.id) ? b.arrivalCode : undefined,
        ...(b.status === 'pending' && phones.get(b.dachaId)?.length ? { hostPhones: phones.get(b.dachaId) } : {}),
        ...(stays.has(b.dachaId) ? { stay: stays.get(b.dachaId) } : {}),
        ...(location ? { location } : {}),
        ...(b.status === 'completed' ? { reviewed: reviewed.has(b.id) } : {}),
      };
    });
  }

  async reportProblem(b: Booking, kind: ProblemKind, text: string) {
    await latency(400);
    if (text.trim().length < PROBLEM_TEXT_MIN) throw new Error('Muammoni batafsilroq yozing');
    const stored = allBookings().find((x) => x.id === b.id);
    if (!stored || stored.status !== 'pending') throw new Error('Bu bron bo‘yicha murojaat qilib bo‘lmaydi');
    if (stored.problem) throw new Error('Murojaatingiz allaqachon qabul qilingan');
    return patchStored(b.id, (x) => ({ ...x, problem: { kind, text: text.trim(), at: new Date().toISOString() } }))!;
  }

  async review(b: Booking, input: ReviewInput) {
    await latency();
    const stored = read<Booking[]>('bookings.' + b.userId, []).find((x) => x.id === b.id);
    if (!stored || b.status !== 'completed') throw new Error('Sharhni dam olib bo‘lgach yozish mumkin');
    if (addDays(stored.checkOut, REVIEW_WINDOW_DAYS) < todayIso()) throw new Error('Sharh yozish muddati o‘tgan');
    const list = storedReviews();
    if (list.some((r) => r.bookingId === b.id)) throw new Error('Bu bron uchun sharh yozilgan');
    const name = read<User[]>('users', []).find((u) => u.id === b.userId)?.name ?? '';
    list.push({
      id: uid(),
      bookingId: b.id,
      dachaId: b.dachaId,
      author: name.trim().split(/\s+/)[0] || 'Mehmon',
      scores: input.scores,
      rating: Math.round(average(input.scores) * 10) / 10,
      text: input.text.trim(),
      stayedAt: stored.checkIn,
      createdAt: new Date().toISOString(),
    });
    write('reviews', list);
  }

  async create(userId: string, req: BookingRequest) {
    await latency(700);
    const dacha = await this.dachas.get(req.dachaId);
    if (!dacha) throw new Error('Dacha topilmadi');
    const quote = stayQuote(dacha, req.checkIn, req.checkOut);
    if (quote.nights < 1) throw new Error('Sanalarni tekshiring');
    if (quote.tooShort) throw new Error(`Kamida ${dacha.minNights} kecha bron qilinadi`);
    if (req.guests > dacha.maxGuests) throw new Error(`Ko‘pi bilan ${dacha.maxGuests} mehmon`);
    if (!acceptsGuestType(dacha, req.guestType)) throw new Error(`Bu dacha ${guestTypeLabel(req.guestType).toLowerCase()} mehmonlarni qabul qilmaydi`);
    if (!isFree((await this.dachas.busy())[dacha.id], req.checkIn, req.checkOut)) {
      throw new Error('Bu sanalarda dacha band. Boshqa sanani tanlang');
    }
    const wallet = loyaltyOf(userId);
    const price = priceBreakdown(quote.subtotal, wallet.balance, req.usePoints, wallet.stays);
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
      arrivalCode: String(Math.floor(Math.random() * 10_000)).padStart(4, '0'),
      ...(req.guestType ? { guestType: req.guestType } : {}),
      commission: commissionFor(dacha.ownerId ? founders()[dacha.ownerId] : undefined),
    };
    write('bookings.' + userId, [booking, ...read<Booking[]>('bookings.' + userId, [])]);
    addEntry(userId, 'spent', price.pointsUsed, dacha.name, booking.id);
    addEntry(userId, 'pending', price.pointsEarned, dacha.name, booking.id);
    return withPrize(booking);
  }

  async spin(b: Booking) {
    await latency(500);
    const stored = read<Booking[]>('bookings.' + b.userId, []).find((x) => x.id === b.id);
    if (!stored) throw new Error('Bron topilmadi');
    const done = spins()[b.id];
    if (done) return { prize: done.prize, segment: segmentFor(done.prize.id) };
    if (stored.status !== 'pending') throw new Error('Baraban to‘langan va hali boshlanmagan bron uchun aylantiriladi');
    const rnd = crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
    const p = drawPrize(rnd, spinLimits(stored));
    const prize: BookingPrize = { id: p.id, kind: p.kind, title: p.title, emoji: p.emoji, cost: p.cost, status: 'won' };
    write('prizeSpins', { ...spins(), [b.id]: { prize, createdAt: new Date().toISOString() } });
    if (p.kind === 'points') addEntry(b.userId, 'pending', p.cost, `Baraban: ${p.title}`, b.id);
    return { prize, segment: segmentFor(p.id) };
  }

  async demoArrive(b: Booking) {
    write('demoCheckedIn', [...new Set([...arrivedIds(), b.id])]);
  }

  async cancel(b: Booking): Promise<CancelResult> {
    await latency(400);
    const quote = guestCancelQuote(b);
    if (b.status !== 'pending') throw new Error('Bu bronni bekor qilib bo‘lmaydi');
    if (!quote) throw new Error('Kelish kuni keldi: bronni endi bekor qilib bo‘lmaydi. Uy egasi bilan bog‘laning');
    return cancelStored(b.id, 'guest', quote.refund);
  }
}

/** Marks a stored booking cancelled and drops its pending points (demo; no money moves). */
/** Rewrites one stored booking wherever it lives (demo). */
function patchStored(bookingId: string, fn: (b: Booking) => Booking): Booking | null {
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)?.slice(PREFIX.length);
    if (!key?.startsWith('bookings.')) continue;
    const list = read<Booking[]>(key, []);
    const b = list.find((x) => x.id === bookingId);
    if (!b) continue;
    const next = fn(b);
    write(key, list.map((x) => (x.id === bookingId ? next : x)));
    return next;
  }
  return null;
}

const problemOpen = (b: Booking) => !!b.problem && !b.problem.resolution;

function cancelStored(bookingId: string, by: 'guest' | 'host' | 'admin', refund: number, reason?: string): CancelResult {
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)?.slice(PREFIX.length);
    if (!key?.startsWith('bookings.')) continue;
    const list = read<Booking[]>(key, []);
    const b = list.find((x) => x.id === bookingId);
    if (!b) continue;
    const booking: Booking = { ...b, status: 'cancelled', cancelledBy: by, refund, ...(reason ? { cancelReason: reason } : {}) };
    write(key, list.map((x) => (x.id === bookingId ? booking : x)));
    const a = loyaltyOf(b.userId);
    const pendingOf = a.history.filter((e) => e.bookingId === bookingId && e.kind === 'pending');
    const spent = a.history.find((e) => e.bookingId === bookingId && e.kind === 'spent');
    setPrizeStatus(bookingId, 'cancelled');
    // The wallet gets back the same share of what it paid as the card.
    const back = spent && b.paid ? Math.round(spent.points * (refund / b.paid)) : 0;
    const history = a.history
      .filter((e) => !pendingOf.includes(e) && !(e === spent && back >= spent.points))
      .map((e) => (e === spent ? { ...e, points: e.points - back } : e));
    write('wallet.' + b.userId, { ...a, balance: a.balance + back, pending: a.pending - pendingOf.reduce((s, e) => s + e.points, 0), history });
    return { booking, refund };
  }
  throw new Error('Bron topilmadi');
}

@Injectable()
export class LocalHostRepository extends HostRepository {
  async listings(ownerId: string) {
    return hostListings().filter((d) => d.ownerId === ownerId);
  }

  async create(dacha: Dacha, acceptOffer = false) {
    const users = read<User[]>('users', []);
    const owner = users.find((u) => u.id === dacha.ownerId);
    if (owner && !owner.hostTermsAccepted) {
      if (!acceptOffer) throw new Error('Uy egalari uchun ofertani qabul qiling');
      write('users', users.map((u) => (u === owner ? { ...u, hostTermsAccepted: true } : u)));
    }
    return this.put({ ...dacha, status: 'review' });
  }

  async update(dacha: Dacha) {
    const prev = hostListings().find((d) => d.id === dacha.id);
    // A rejected listing goes back to review once the host fixes it.
    const status = !prev?.status || prev.status === 'rejected' ? 'review' : prev.status;
    return this.put({ ...dacha, status, rejectReason: undefined });
  }

  /** Demo: the host may approve their own listing. */
  async setStatus(id: string, status: ListingStatus) {
    const d = hostListings().find((x) => x.id === id);
    if (!d) throw new Error('E’lon topilmadi');
    if (d.status === 'rejected') throw new Error('E’lon rad etilgan. Tahrirlab, qayta yuboring');
    if (status === 'published') grantFounder(d.ownerId);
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
    const paid = allBookings().filter((b) => b.dachaId === id && b.status === 'pending' && b.checkOut >= todayIso()).length;
    if (paid)
      throw new Error(`Bu dachada ${paid} ta to‘langan bron bor. Mehmonlarni qabul qilganingizdan keyin o‘chira olasiz; hozircha e’lonni to‘xtatib qo‘yishingiz mumkin.`);
    write('host.listings', hostListings().filter((d) => d.id !== id));
    write('host.blocks.' + id, []);
  }

  async blocks(dachaId: string) {
    return read<string[]>('host.blocks.' + dachaId, []);
  }

  async setBlocks(dachaId: string, days: string[]) {
    write('host.blocks.' + dachaId, [...new Set(days)].sort());
  }

  async setDeals(dachaId: string, deals: Record<string, number>) {
    const d = hostListings().find((x) => x.id === dachaId);
    if (!d) throw new Error('E’lon topilmadi');
    return this.put({ ...d, deals: cleanDeals(deals) });
  }

  async setPrices(dachaId: string, prices: Record<string, number>) {
    const d = hostListings().find((x) => x.id === dachaId);
    if (!d) throw new Error('E’lon topilmadi');
    return this.put({ ...d, prices: cleanPrices(prices) });
  }

  async bookings(dachaIds: string[]): Promise<HostBooking[]> {
    const users = read<User[]>('users', []);
    const arrived = arrivedIds();
    return allBookings()
      .filter((b) => dachaIds.includes(b.dachaId) && (b.status === 'pending' || b.status === 'completed'))
      .sort((a, b) => a.checkIn.localeCompare(b.checkIn))
      .map((booking) => {
        const guest = users.find((u) => u.id === booking.userId);
        return {
          booking: { ...withPrize(booking), canSpin: undefined, arrivalCode: undefined },
          guestName: guest?.name ?? 'Mehmon',
          guestPhone: guest?.phone ?? '',
          arrived: booking.status === 'completed' || arrived.includes(booking.id),
        };
      });
  }

  async terms(ownerId: string): Promise<HostTerms> {
    const until = founders()[ownerId];
    const live = until && new Date(until) > new Date() ? until : undefined;
    return { commission: commissionFor(live), ...(live ? { founderUntil: live } : {}) };
  }

  async cancelBooking(bookingId: string, reason: string) {
    await latency(400);
    const b = allBookings().find((x) => x.id === bookingId);
    if (!b || b.status !== 'pending') throw new Error('Faqat oldindagi bronni bekor qilish mumkin');
    return cancelStored(bookingId, 'host', hostCancelQuote(b).refund, reason);
  }

  /** Marks arrival with the guest's code; the guest's points are credited on their next load. */
  async confirmArrival(bookingId: string, code: string) {
    await latency(300);
    const b = allBookings().find((x) => x.id === bookingId);
    if (!b || b.status !== 'pending') throw new Error('Bron faol emas');
    if (problemOpen(b)) throw new Error('Mehmon muammo bildirgan. Escape operatori tekshirmoqda, to‘lov qarordan keyin o‘tadi');
    const key = 'arrivalTries.' + bookingId;
    const tries = read<number>(key, 0);
    const locked = 'Kod ko‘p marta noto‘g‘ri kiritildi. Escape operatori bilan bog‘laning';
    if (tries >= ARRIVAL_CODE_TRIES) throw new Error(locked);
    if (b.arrivalCode && code.trim() !== b.arrivalCode) {
      write(key, tries + 1);
      const left = ARRIVAL_CODE_TRIES - tries - 1;
      throw new Error(left > 0 ? `Kod noto‘g‘ri. Yana ${left} marta urinish mumkin` : locked);
    }
    write('demoCheckedIn', [...new Set([...arrivedIds(), bookingId])]);
    setPrizeStatus(bookingId, 'delivered');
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

function localPrizeStats(): PrizeStats {
  const month = monthOf(new Date().toISOString());
  const live = Object.values(spins()).filter((s) => monthOf(s.createdAt) === month && s.prize.status !== 'cancelled');
  const byPrize: Record<string, number> = {};
  for (const s of live) byPrize[s.prize.id] = (byPrize[s.prize.id] ?? 0) + 1;
  const pool = allBookings()
    .filter((b) => (b.status === 'pending' || b.status === 'completed') && monthOf(b.createdAt) === month)
    .reduce((sum, b) => sum + spinBudget(b.subtotal, rateOf(b)), DEMO_POOL);
  return { spins: live.length, won: live.filter((s) => s.prize.kind !== 'none').length, cost: live.reduce((x, s) => x + s.prize.cost, 0), pool, byPrize };
}

/** Demo admin: works on everything stored in this browser. */
@Injectable()
export class LocalAdminRepository extends AdminRepository {
  async stats(): Promise<AdminStats> {
    const listings: Record<ListingStatus, number> = { review: 0, published: 0, paused: 0, rejected: 0 };
    for (const d of everyListing()) listings[d.status ?? 'review']++;
    const bookings = allBookings().filter((b) => b.status !== 'cancelled');
    const turnover = bookings.reduce((s, b) => s + b.subtotal, 0);
    return {
      users: read<User[]>('users', []).length,
      listings,
      bookings: bookings.length,
      upcoming: bookings.filter((b) => b.status === 'pending' && b.checkOut > todayIso()).length,
      turnover,
      commission: bookings.reduce((s, b) => s + feeOf(b), 0),
      payoutHeld: bookings.filter((b) => b.status === 'pending').reduce((s, b) => s + hostPayout(b.subtotal, rateOf(b)), 0),
      payoutReleased: bookings.filter((b) => b.status === 'completed').reduce((s, b) => s + hostPayout(b.subtotal, rateOf(b)), 0),
      prizes: localPrizeStats(),
    };
  }

  async listings(status: ListingStatus): Promise<AdminListing[]> {
    await latency(150);
    const users = read<User[]>('users', []);
    return everyListing()
      .filter((d) => d.status === status)
      .map((dacha) => {
        const owner = users.find((u) => u.id === dacha.ownerId);
        return { dacha, ownerName: owner?.name ?? dacha.host.name, ownerPhone: owner?.phone ?? '' };
      });
  }

  async approve(id: string, verified: boolean) {
    grantFounder(everyListing().find((d) => d.id === id)?.ownerId);
    this.change(id, (d) => ({ ...d, status: 'published', rejectReason: undefined, verified, host: { ...d.host, verified } }));
  }

  async reject(id: string, reason: string) {
    this.change(id, (d) => ({ ...d, status: 'rejected', rejectReason: reason }));
  }

  async resolveProblem(bookingId: string, decision: 'released' | 'refunded', note: string) {
    await latency(300);
    const b = allBookings().find((x) => x.id === bookingId);
    if (!b?.problem || b.problem.resolution || b.status !== 'pending') throw new Error('Ochiq murojaat yo‘q');
    patchStored(bookingId, (x) => ({ ...x, problem: { ...x.problem!, resolution: decision } }));
    if (decision === 'refunded') cancelStored(bookingId, 'admin', b.paid, note);
    else {
      write('demoCheckedIn', [...new Set([...arrivedIds(), bookingId])]);
      setPrizeStatus(bookingId, 'delivered');
    }
  }

  async bookings(): Promise<AdminBooking[]> {
    const users = read<User[]>('users', []);
    const names = new Map(everyListing().map((d) => [d.id, d.name]));
    const phones = new Map(everyListing().map((d) => [d.id, d.phones ?? []]));
    return allBookings()
      .filter((b) => b.status !== 'cancelled')
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((booking) => {
        const guest = users.find((u) => u.id === booking.userId);
        return {
          booking,
          dachaName: names.get(booking.dachaId) ?? 'Dacha',
          guestName: guest?.name ?? 'Mehmon',
          guestPhone: guest?.phone ?? '',
          hostPhones: phones.get(booking.dachaId),
          payout: {
            amount: hostPayout(booking.subtotal, rateOf(booking)),
            status: booking.status === 'completed' ? ('released' as const) : ('held' as const),
          },
        };
      });
  }

  async analytics(days: number): Promise<AdminAnalytics> {
    await latency(150);
    const today = todayIso();
    const listings = new Map(everyListing().map((d) => [d.id, d]));
    const real: AnalyticsBooking[] = allBookings().flatMap((b) => {
      const d = listings.get(b.dachaId);
      return d ? [{ ...b, dachaName: d.name, region: d.region }] : [];
    });
    const sample = sampleHistory(today, days * 2 + 31);
    const users = read<User[]>('users', []).map((u) => u.createdAt);
    return {
      ...buildAnalytics({ bookings: [...sample.bookings, ...real], userCreated: [...sample.users, ...users], days, today }),
      sample: true,
    };
  }

  private change(id: string, fn: (d: Dacha) => Dacha) {
    const hosted = hostListings();
    if (hosted.some((d) => d.id === id)) {
      write('host.listings', hosted.map((d) => (d.id === id ? fn(d) : d)));
      return;
    }
    const seed = seedDachas().find((d) => d.id === id);
    if (!seed) throw new Error('E’lon topilmadi');
    const next = fn(seed);
    write('admin.seed', { ...seedOverrides(), [id]: { status: next.status, rejectReason: next.rejectReason, verified: next.verified } });
  }
}

export const LOCAL_DATA_PROVIDERS: Provider[] = [
  { provide: AuthRepository, useClass: LocalAuthRepository },
  { provide: DachaRepository, useClass: LocalDachaRepository },
  { provide: BookingRepository, useClass: LocalBookingRepository },
  { provide: LoyaltyRepository, useClass: LocalLoyaltyRepository },
  { provide: FavoritesRepository, useClass: LocalFavoritesRepository },
  { provide: HostRepository, useClass: LocalHostRepository },
  { provide: AdminRepository, useClass: LocalAdminRepository },
];

/**
 * Demo only: a made-up but stable sales history for the seed dachas, so the admin
 * charts have something to show. Busier in summer and on weekends.
 */
function sampleHistory(today: string, span: number): { bookings: AnalyticsBooking[]; users: string[] } {
  let seed = 20251;
  const rand = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  const methods = ['payme', 'click', 'uzum', 'card'] as const;
  const bookings: AnalyticsBooking[] = [];
  const users: string[] = [];
  for (let i = span - 1; i >= 0; i--) {
    const day = addDays(today, -i);
    const month = Number(day.slice(5, 7));
    const season = [0.5, 0.5, 0.8, 1.1, 1.5, 2.3, 2.8, 2.7, 1.7, 1.1, 0.7, 0.9][month - 1];
    const count = Math.floor(season * (1 + rand() * 1.6));
    for (let n = 0; n < count; n++) {
      const d = DACHAS[Math.floor(rand() * rand() * DACHAS.length)];
      const nights = 1 + Math.floor(rand() * rand() * 4);
      const r = rand();
      const status = r < 0.08 ? 'cancelled' : r < 0.14 ? 'expired' : 'completed';
      bookings.push({
        userId: 'demo-' + Math.floor(rand() * 900),
        dachaId: d.id,
        dachaName: d.name,
        region: d.region,
        checkIn: addDays(day, 2 + Math.floor(rand() * 20)),
        nights,
        subtotal: d.pricePerNight * nights,
        status,
        paymentMethod: methods[Math.floor(rand() * rand() * 4)],
        createdAt: day + 'T10:00:00.000Z',
      });
    }
    for (let n = Math.floor(season * rand() * 3); n > 0; n--) users.push(day);
  }
  return { bookings, users };
}

import type { ProblemKind } from '../arrival';
import { Injectable, Provider, inject } from '@angular/core';
import { environment } from '../../../environments/environment';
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
  Review,
  ReviewInput,
  User, HostTerms } from '../models';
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
  SpinResult,
  TelegramPoll,
} from './repositories';

const TOKEN_KEY = 'escape.api.token';
const USER_KEY = 'escape.api.user';

function storage(key: string, value?: string | null): string | null {
  try {
    if (value === undefined) return localStorage.getItem(key);
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* storage blocked: session lasts until reload */
  }
  return null;
}

/** Thin fetch wrapper: base URL, bearer token, readable errors. */
@Injectable({ providedIn: 'root' })
export class ApiClient {
  private base = environment.apiUrl.replace(/\/$/, '') + '/api';
  private token = storage(TOKEN_KEY);

  setToken(token: string | null) {
    this.token = token;
    storage(TOKEN_KEY, token);
  }

  hasToken() {
    return !!this.token;
  }

  async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers: Record<string, string> = {};
    if (this.token) headers['Authorization'] = `Bearer ${this.token}`;
    const isForm = body instanceof FormData;
    if (body !== undefined && !isForm) headers['Content-Type'] = 'application/json';
    let res: Response;
    try {
      res = await fetch(this.base + path, {
        method,
        headers,
        body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
      });
    } catch {
      throw new Error('Server bilan aloqa yo‘q. Internetni tekshiring');
    }
    const data = res.status === 204 ? null : await res.json().catch(() => null);
    if (res.status === 401 && this.token) {
      this.setToken(null);
      storage(USER_KEY, null);
      location.assign('/');
    }
    if (!res.ok) throw new Error(data?.message ?? 'Serverda xatolik. Keyinroq urinib ko‘ring');
    return data as T;
  }

  get<T>(path: string) {
    return this.request<T>('GET', path);
  }
  post<T>(path: string, body: unknown = {}) {
    return this.request<T>('POST', path, body);
  }
  put<T>(path: string, body: unknown) {
    return this.request<T>('PUT', path, body);
  }
  patch<T>(path: string, body: unknown) {
    return this.request<T>('PATCH', path, body);
  }
  delete<T>(path: string) {
    return this.request<T>('DELETE', path);
  }
}

@Injectable()
export class HttpAuthRepository extends AuthRepository {
  private api = inject(ApiClient);

  requestCode(phone: string) {
    return this.api.post<{ demoCode?: string }>('/auth/code', { phone });
  }

  async verifyCode(phone: string, code: string) {
    try {
      // The login page asks for consent before a code can be requested.
      const res = await this.api.post<{ token: string; user: User }>('/auth/verify', { phone, code, acceptTerms: true });
      this.api.setToken(res.token);
      if (!res.user.name) return { ok: true, user: null };
      this.remember(res.user);
      return { ok: true, user: res.user };
    } catch (err) {
      return { ok: false, user: null, error: (err as Error).message };
    }
  }

  async loginOptions() {
    try {
      return await this.api.get<{ telegram: boolean }>('/auth/options');
    } catch {
      return { telegram: false };
    }
  }

  startTelegram() {
    return this.api.post<{ token: string; link: string }>('/auth/telegram/start', { acceptTerms: true });
  }

  async pollTelegram(token: string): Promise<TelegramPoll> {
    try {
      const res = await this.api.post<{ pending?: boolean; opened?: boolean; token?: string; user?: User }>('/auth/telegram/status', { token });
      if (res.pending || !res.token || !res.user) return { pending: true, opened: res.opened, user: null };
      this.api.setToken(res.token);
      if (!res.user.name) return { pending: false, phone: res.user.phone, user: null };
      this.remember(res.user);
      return { pending: false, phone: res.user.phone, user: res.user };
    } catch (err) {
      return { pending: false, user: null, error: (err as Error).message };
    }
  }

  /** The account already exists after verification; this sets the name. */
  async register(_phone: string, name: string) {
    return this.updateUser({ name } as User);
  }

  async updateUser(user: User) {
    const saved = await this.api.patch<User>('/me', { name: user.name });
    this.remember(saved);
    return saved;
  }

  currentUser(): User | null {
    if (!this.api.hasToken()) return null;
    try {
      return JSON.parse(storage(USER_KEY) ?? 'null');
    } catch {
      return null;
    }
  }

  async refresh() {
    if (!this.api.hasToken()) return null;
    try {
      const user = await this.api.get<User>('/me');
      this.remember(user);
      return user.name ? user : null;
    } catch {
      return this.currentUser();
    }
  }

  signOut() {
    this.api.setToken(null);
    storage(USER_KEY, null);
  }

  private remember(user: User) {
    storage(USER_KEY, JSON.stringify(user));
  }
}

@Injectable()
export class HttpDachaRepository extends DachaRepository {
  private api = inject(ApiClient);
  list() {
    return this.api.get<Dacha[]>('/dachas');
  }
  async get(id: string) {
    try {
      return await this.api.get<Dacha>(`/dachas/${encodeURIComponent(id)}`);
    } catch {
      return undefined;
    }
  }
  busy() {
    return this.api.get<Record<string, DateRange[]>>('/dachas/busy');
  }
  reviews(id: string) {
    return this.api.get<Review[]>(`/dachas/${encodeURIComponent(id)}/reviews`);
  }
}

@Injectable()
export class HttpBookingRepository extends BookingRepository {
  private api = inject(ApiClient);
  list() {
    return this.api.get<Booking[]>('/bookings');
  }
  create(_userId: string, req: BookingRequest) {
    return this.api.post<Booking>('/bookings', req);
  }
  spin(b: Booking) {
    return this.api.post<SpinResult>(`/bookings/${b.id}/spin`);
  }
  async demoArrive(b: Booking) {
    await this.api.post(`/bookings/${b.id}/demo-arrive`);
  }
  cancel(b: Booking) {
    return this.api.post<CancelResult>(`/bookings/${b.id}/cancel`);
  }
  async review(b: Booking, input: ReviewInput) {
    await this.api.post(`/bookings/${b.id}/review`, input);
  }
  reportProblem(b: Booking, kind: ProblemKind, text: string) {
    return this.api.post<Booking>(`/bookings/${b.id}/problem`, { kind, text });
  }
}

@Injectable()
export class HttpLoyaltyRepository extends LoyaltyRepository {
  private api = inject(ApiClient);
  get() {
    return this.api.get<LoyaltyAccount>('/loyalty');
  }
}

@Injectable()
export class HttpFavoritesRepository extends FavoritesRepository {
  private api = inject(ApiClient);
  list() {
    return this.api.get<string[]>('/favorites');
  }
  async save(_userId: string, ids: string[]) {
    await this.api.put('/favorites', { ids });
  }
}

/** Fields the server accepts for a listing. */
function listingBody(d: Dacha) {
  return {
    name: d.name,
    region: d.region,
    village: d.village,
    type: d.type,
    maxGuests: d.maxGuests,
    bedrooms: d.bedrooms,
    beds: d.beds,
    baths: d.baths,
    areaM2: d.areaM2,
    pricePerNight: d.pricePerNight,
    weekendPrice: d.weekendPrice,
    minNights: d.minNights,
    deposit: d.deposit,
    checkInTime: d.checkInTime,
    checkOutTime: d.checkOutTime,
    amenities: d.amenities,
    rules: d.rules,
    description: d.description,
    photos: d.photos,
    ...(d.location ? { location: d.location } : {}),
  };
}

@Injectable()
export class HttpHostRepository extends HostRepository {
  private api = inject(ApiClient);

  listings() {
    return this.api.get<Dacha[]>('/host/listings');
  }
  create(d: Dacha, acceptOffer = false) {
    return this.api.post<Dacha>('/host/listings', { ...listingBody(d), ...(acceptOffer ? { acceptOffer } : {}) });
  }
  update(d: Dacha) {
    return this.api.put<Dacha>(`/host/listings/${d.id}`, listingBody(d));
  }
  setStatus(id: string, status: ListingStatus) {
    return this.api.patch<Dacha>(`/host/listings/${id}/status`, { status });
  }
  async uploadPhoto(dataUrl: string) {
    const blob = await (await fetch(dataUrl)).blob();
    const form = new FormData();
    form.append('file', blob, 'photo.jpg');
    return (await this.api.request<{ url: string }>('POST', '/uploads', form)).url;
  }
  async remove(id: string) {
    await this.api.delete(`/host/listings/${id}`);
  }
  blocks(id: string) {
    return this.api.get<string[]>(`/host/listings/${id}/blocks`);
  }
  async setBlocks(id: string, days: string[]) {
    await this.api.put(`/host/listings/${id}/blocks`, { days });
  }
  setDeals(id: string, deals: Record<string, number>) {
    return this.api.put<Dacha>(`/host/listings/${id}/deals`, { deals });
  }

  setPrices(id: string, prices: Record<string, number>) {
    return this.api.put<Dacha>(`/host/listings/${id}/prices`, { prices });
  }
  bookings() {
    return this.api.get<HostBooking[]>('/host/bookings');
  }
  terms() {
    return this.api.get<HostTerms>('/host/terms');
  }
  async confirmArrival(bookingId: string, code: string) {
    await this.api.post(`/host/bookings/${bookingId}/arrived`, { code });
  }
  cancelBooking(bookingId: string, reason: string) {
    return this.api.post<CancelResult>(`/host/bookings/${bookingId}/cancel`, { reason });
  }
}

@Injectable()
export class HttpAdminRepository extends AdminRepository {
  private api = inject(ApiClient);
  stats() {
    return this.api.get<AdminStats>('/admin/stats');
  }
  listings(status: ListingStatus) {
    return this.api.get<AdminListing[]>(`/admin/listings?status=${status}`);
  }
  async approve(id: string, verified: boolean) {
    await this.api.post(`/admin/listings/${id}/approve`, { verified });
  }
  async reject(id: string, reason: string) {
    await this.api.post(`/admin/listings/${id}/reject`, { reason });
  }
  async resolveProblem(bookingId: string, decision: 'released' | 'refunded', note: string) {
    await this.api.post(`/admin/bookings/${bookingId}/resolve`, { decision, note });
  }
  bookings() {
    return this.api.get<AdminBooking[]>('/admin/bookings');
  }
  analytics(days: number) {
    return this.api.get<AdminAnalytics>(`/admin/analytics?days=${days}`);
  }
}

export const HTTP_DATA_PROVIDERS: Provider[] = [
  { provide: AuthRepository, useClass: HttpAuthRepository },
  { provide: DachaRepository, useClass: HttpDachaRepository },
  { provide: BookingRepository, useClass: HttpBookingRepository },
  { provide: LoyaltyRepository, useClass: HttpLoyaltyRepository },
  { provide: FavoritesRepository, useClass: HttpFavoritesRepository },
  { provide: HostRepository, useClass: HttpHostRepository },
  { provide: AdminRepository, useClass: HttpAdminRepository },
];

import { Injectable, computed, inject, signal } from '@angular/core';
import { AdminRepository } from '../data/repositories';
import { AdminAnalytics, AdminBooking, AdminListing, AdminStats, ListingStatus } from '../models';
import { DachaStore } from './dacha.store';
import { HostStore } from './host.store';

export type AdminTab = ListingStatus | 'bookings' | 'stats' | 'overview';

@Injectable({ providedIn: 'root' })
export class AdminStore {
  private repo = inject(AdminRepository);
  private dachas = inject(DachaStore);
  private host = inject(HostStore);

  readonly stats = signal<AdminStats | null>(null);
  readonly listings = signal<AdminListing[]>([]);
  readonly bookings = signal<AdminBooking[]>([]);
  readonly tab = signal<AdminTab>('overview');
  readonly analytics = signal<AdminAnalytics | null>(null);
  readonly period = signal(30);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly reviewCount = computed(() => this.stats()?.listings.review ?? 0);

  async load(tab = this.tab()) {
    this.tab.set(tab);
    this.loading.set(true);
    this.error.set('');
    try {
      const [stats] = await Promise.all([
        this.repo.stats(),
        tab === 'stats'
          ? this.repo.analytics(this.period()).then((a) => this.analytics.set(a))
          : tab === 'bookings' || tab === 'overview'
            ? this.repo.bookings().then((b) => this.bookings.set(b))
            : this.repo.listings(tab).then((l) => this.listings.set(l)),
      ]);
      this.stats.set(stats);
    } catch (err) {
      this.error.set((err as Error).message);
    }
    this.loading.set(false);
  }

  async setPeriod(days: number) {
    this.period.set(days);
    await this.load('stats');
  }

  async approve(id: string, verified: boolean) {
    await this.repo.approve(id, verified);
    await this.afterChange();
  }

  /** Decides a guest's "Muammo bor" report, then reloads bookings and stats. */
  async resolveProblem(bookingId: string, decision: 'released' | 'refunded', note: string) {
    await this.repo.resolveProblem(bookingId, decision, note.trim());
    const [b, s] = await Promise.all([this.repo.bookings(), this.repo.stats()]);
    this.bookings.set(b);
    this.stats.set(s);
  }

  async reject(id: string, reason: string) {
    await this.repo.reject(id, reason.trim());
    await this.afterChange();
  }

  /** Search results and the host cabinet both show listing status. */
  private async afterChange() {
    await Promise.all([this.load(), this.dachas.reload(), this.host.load()]);
  }
}

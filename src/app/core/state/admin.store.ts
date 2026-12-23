import { Injectable, computed, inject, signal } from '@angular/core';
import { AdminRepository } from '../data/repositories';
import { AdminBooking, AdminListing, AdminStats, ListingStatus } from '../models';
import { DachaStore } from './dacha.store';
import { HostStore } from './host.store';

export type AdminTab = ListingStatus | 'bookings';

@Injectable({ providedIn: 'root' })
export class AdminStore {
  private repo = inject(AdminRepository);
  private dachas = inject(DachaStore);
  private host = inject(HostStore);

  readonly stats = signal<AdminStats | null>(null);
  readonly listings = signal<AdminListing[]>([]);
  readonly bookings = signal<AdminBooking[]>([]);
  readonly tab = signal<AdminTab>('review');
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
        tab === 'bookings'
          ? this.repo.bookings().then((b) => this.bookings.set(b))
          : this.repo.listings(tab).then((l) => this.listings.set(l)),
      ]);
      this.stats.set(stats);
    } catch (err) {
      this.error.set((err as Error).message);
    }
    this.loading.set(false);
  }

  async approve(id: string, verified: boolean) {
    await this.repo.approve(id, verified);
    await this.afterChange();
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

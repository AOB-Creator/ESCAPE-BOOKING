import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { LoyaltyRepository } from '../data/repositories';
import { tierProgress } from '../loyalty';
import { LoyaltyAccount } from '../models';
import { AuthStore } from './auth.store';

const EMPTY: LoyaltyAccount = { balance: 0, pending: 0, lifetime: 0, stays: 0, history: [] };

@Injectable({ providedIn: 'root' })
export class LoyaltyStore {
  private repo = inject(LoyaltyRepository);
  private auth = inject(AuthStore);
  readonly account = signal<LoyaltyAccount>(EMPTY);
  readonly balance = computed(() => this.account().balance);
  readonly progress = computed(() => tierProgress(this.account().stays));
  /** Cashback rate of the next booking. */
  readonly rate = computed(() => this.progress().tier.rate);
  private loadedFor: string | null = null;
  private loading: Promise<void> = Promise.resolve();

  constructor() {
    effect(() => {
      this.auth.user();
      this.ready();
    });
  }

  /** Resolves once the signed-in user's account is loaded. */
  ready(): Promise<void> {
    const user = this.auth.user();
    if (!user) {
      this.loadedFor = null;
      this.account.set(EMPTY);
      return Promise.resolve();
    }
    if (this.loadedFor !== user.id) {
      this.loadedFor = user.id;
      this.loading = this.repo.get(user.id).then((a) => this.account.set(a));
    }
    return this.loading;
  }

  /** Reloads the account after the server changed it (booking, arrival). */
  refresh(): Promise<void> {
    const user = this.auth.user();
    if (!user) return Promise.resolve();
    this.loadedFor = user.id;
    this.loading = this.repo.get(user.id).then((a) => this.account.set(a));
    return this.loading;
  }
}

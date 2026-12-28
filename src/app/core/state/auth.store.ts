import { Injectable, computed, inject, signal } from '@angular/core';
import { DEMO } from '../config';
import { AuthRepository } from '../data/repositories';
import { User } from '../models';

@Injectable({ providedIn: 'root' })
export class AuthStore {
  private repo = inject(AuthRepository);
  readonly user = signal<User | null>(this.repo.currentUser());
  readonly isSignedIn = computed(() => this.user() !== null);
  readonly firstName = computed(() => this.user()?.name.split(' ')[0] ?? '');
  /** In the demo everyone may open the admin panel. */
  readonly isAdmin = computed(() => this.isSignedIn() && (DEMO || this.user()?.role === 'admin'));

  constructor() {
    if (this.user()) this.repo.refresh().then((u) => u && this.user.set(u));
  }

  requestCode(phone: string) {
    return this.repo.requestCode(phone);
  }

  /** `needsName` is true when the phone number is new. */
  async verify(phone: string, code: string): Promise<{ ok: boolean; needsName: boolean; error?: string }> {
    const res = await this.repo.verifyCode(phone, code);
    if (res.ok && res.user) this.user.set(res.user);
    return { ok: res.ok, needsName: res.ok && !res.user, error: res.error };
  }

  loginOptions() {
    return this.repo.loginOptions();
  }

  startTelegram() {
    return this.repo.startTelegram();
  }

  /** Like verify, plus the phone Telegram confirmed (needed for the name step). */
  async pollTelegram(token: string) {
    const res = await this.repo.pollTelegram(token);
    if (res.user) this.user.set(res.user);
    return { ...res, needsName: !res.pending && !res.error && !res.user };
  }

  async register(phone: string, name: string) {
    this.user.set(await this.repo.register(phone, name.trim()));
  }

  async rename(name: string) {
    const user = this.user();
    if (!user) return;
    this.user.set(await this.repo.updateUser({ ...user, name: name.trim() }));
  }

  /** Re-reads the account (e.g. after accepting the host offer). */
  async refresh() {
    const u = await this.repo.refresh();
    if (u) this.user.set(u);
  }

  signOut() {
    this.repo.signOut();
    this.user.set(null);
  }
}

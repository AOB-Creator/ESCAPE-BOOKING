import { Injectable, signal } from '@angular/core';

interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * "Add to home screen". Android/desktop Chrome hand us a prompt we can show on a tap;
 * iPhone Safari has none, so the user is told to use Share → "Add to Home Screen".
 */
@Injectable({ providedIn: 'root' })
export class InstallStore {
  private prompt = signal<InstallPromptEvent | null>(null);
  readonly canPrompt = () => this.prompt() !== null;
  readonly installed = signal(matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true);
  readonly isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);

  constructor() {
    addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.prompt.set(e as InstallPromptEvent);
    });
    addEventListener('appinstalled', () => {
      this.installed.set(true);
      this.prompt.set(null);
    });
  }

  /** Shows the browser's install dialog; false if there is none to show. */
  async install(): Promise<boolean> {
    const p = this.prompt();
    if (!p) return false;
    await p.prompt();
    const { outcome } = await p.userChoice;
    this.prompt.set(null);
    if (outcome === 'accepted') this.installed.set(true);
    return true;
  }
}

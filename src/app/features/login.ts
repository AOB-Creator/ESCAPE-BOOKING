import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthStore } from '../core/state/auth.store';
import { formatPhone } from '../core/util/format';
import { Icon } from '../shared/icon';

type Step = 'phone' | 'code' | 'telegram' | 'name';
/** How often the page asks whether the bot got the contact, and for how long. */
const TG_POLL_MS = 2000;
const TG_WAIT_MS = 10 * 60_000;

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page login">
      <header class="topbar">
        <button type="button" class="icon-btn" aria-label="Orqaga" (click)="back()">
          <app-icon name="chevron-left" [size]="22" />
        </button>
      </header>

      @switch (step()) {
        @case ('phone') {
          <form class="login__form" (ngSubmit)="sendCode()">
            <h1 class="h1">Telefon raqamingiz</h1>
            <p class="muted lead">Kirish uchun SMS kod yuboramiz</p>
            <label class="field">
              <span class="field__label">Telefon raqam</span>
              <span class="input input--prefix">
                <span class="input__prefix">+998</span>
                <input #phoneInput name="phone" type="tel" inputmode="numeric" autocomplete="tel-national"
                  placeholder="90 123 45 67" [ngModel]="phoneView()" (ngModelChange)="onPhone($event)"
                  aria-describedby="phone-error" required />
              </span>
            </label>
            <label class="consent">
              <input type="checkbox" name="agree" [ngModel]="agreed()" (ngModelChange)="agreed.set($event)" />
              <span>
                18 yoshga to‘lganman, <a routerLink="/legal/terms" target="_blank">foydalanuvchi ofertasi</a>ni qabul qilaman,
                <a routerLink="/legal/privacy" target="_blank">maxfiylik siyosati</a>ga muvofiq shaxsga doir
                ma’lumotlarimni qayta ishlashga rozilik beraman
              </span>
            </label>
            <p id="phone-error" class="error" role="alert">{{ error() }}</p>
            <button type="submit" class="btn btn--primary btn--block" [disabled]="!phoneValid() || !agreed() || busy()">
              {{ busy() ? 'Yuborilmoqda…' : 'Kod olish' }}
            </button>
            @if (telegram()) {
              <p class="login__or"><span>yoki</span></p>
              <button type="button" class="btn btn--block login__tg" [disabled]="!agreed() || busy()" (click)="startTelegram()">
                <app-icon name="send" [size]="18" /> Telegram orqali kirish
              </button>
              <p class="meta login__tg-note">SMS kutmasdan — raqamingizni Telegram tasdiqlaydi</p>
            }
          </form>
        }
        @case ('telegram') {
          <div class="login__form">
            <span class="login__tg-badge" aria-hidden="true"><app-icon name="send" [size]="28" /></span>
            <h1 class="h1">Telegram orqali kirish</h1>
            <ol class="login__steps">
              <li [class.is-done]="tgOpened()">Escape botini oching va <strong>Start</strong> bosing</li>
              <li>Bot so‘raganda <strong>“📱 Raqamni yuborish”</strong> tugmasini bosing</li>
              <li>Shu sahifaga qayting — kirish o‘zi davom etadi</li>
            </ol>
            @if (tgLink()) {
              <a class="btn btn--block login__tg" [href]="tgLink()" target="_blank" rel="noopener">
                <app-icon name="send" [size]="18" /> Telegram’ni ochish
              </a>
            } @else {
              <p class="hint">Demo rejim: bot javobi bir necha soniyada taqlid qilinadi</p>
            }
            <p class="login__wait" role="status"><span class="login__spinner" aria-hidden="true"></span> {{ tgOpened() ? 'Raqamingiz kutilmoqda…' : 'Tasdiqlash kutilmoqda…' }}</p>
            <p class="error" role="alert">{{ error() }}</p>
            <button type="button" class="btn btn--ghost btn--block" (click)="changePhone()">SMS orqali kirish</button>
          </div>
        }
        @case ('code') {
          <form class="login__form" (ngSubmit)="verify()">
            <h1 class="h1">SMS kodni kiriting</h1>
            <p class="muted lead">{{ phoneFull() }} raqamiga kod yuborildi</p>
            <label class="field">
              <span class="field__label">Tasdiqlash kodi</span>
              <input #codeInput class="input input--code" name="code" type="text" inputmode="numeric"
                autocomplete="one-time-code" maxlength="4" placeholder="••••" [(ngModel)]="code"
                aria-describedby="code-hint code-error" required />
            </label>
            @if (demoCode()) {
              <p id="code-hint" class="hint">Demo rejim: kod {{ demoCode() }}</p>
            }
            <p id="code-error" class="error" role="alert">{{ error() }}</p>
            <button type="submit" class="btn btn--primary btn--block" [disabled]="code.length !== 4 || busy()">
              {{ busy() ? 'Tekshirilmoqda…' : 'Tasdiqlash' }}
            </button>
            <button type="button" class="btn btn--ghost btn--block" (click)="changePhone()">Raqamni o‘zgartirish</button>
          </form>
        }
        @case ('name') {
          <form class="login__form" (ngSubmit)="register()">
            <h1 class="h1">Ismingiz qanday?</h1>
            <p class="muted lead">Bronlar shu ismga rasmiylashtiriladi</p>
            <label class="field">
              <span class="field__label">Ism</span>
              <input #nameInput class="input" name="name" autocomplete="given-name" placeholder="Masalan, Aziz"
                [(ngModel)]="name" required />
            </label>
            <button type="submit" class="btn btn--primary btn--block" [disabled]="name.trim().length < 2 || busy()">
              Davom etish
            </button>
          </form>
        }
      }
    </main>
  `,
  styles: `
    .login { min-height: 100dvh; padding: calc(12px + env(safe-area-inset-top)) 20px 28px; }
    .login__form { display: flex; flex-direction: column; gap: 14px; margin-top: 28px; }
    .lead { margin: -6px 0 10px; }
    .input--code { text-align: center; letter-spacing: 0.5em; font-size: 22px; }
    .error:empty { display: none; }
    .login__or { display: flex; align-items: center; gap: 12px; margin: 4px 0; color: var(--muted); font-size: 13px; }
    .login__or::before, .login__or::after { content: ''; flex: 1; height: 1px; background: var(--border); }
    .login__tg { background: #229ed9; color: #fff; gap: 8px; }
    .login__tg:hover:not(:disabled) { background: #1c8cc2; }
    .login__tg:disabled { opacity: 0.45; }
    .login__tg-note { margin: -6px 0 0; text-align: center; }
    .login__tg-badge { display: grid; place-items: center; width: 56px; height: 56px; border-radius: 18px; background: #e5f4fb; color: #229ed9; }
    .login__steps { margin: 0 0 6px; padding-left: 22px; list-style: decimal; display: flex; flex-direction: column; gap: 10px; line-height: 1.45; }
    .login__steps li.is-done { color: var(--muted); text-decoration: line-through; }
    .login__wait { display: flex; align-items: center; justify-content: center; gap: 8px; margin: 4px 0; color: var(--muted); font-size: 14px; }
    .login__spinner { width: 16px; height: 16px; border-radius: 50%; border: 2px solid var(--border); border-top-color: #229ed9; animation: tgspin 0.8s linear infinite; }
    @keyframes tgspin { to { transform: rotate(360deg); } }
    @media (prefers-reduced-motion: reduce) { .login__spinner { animation: none; } }
    @media (min-width: 960px) {
      .login { min-height: auto; max-width: 460px; margin: 10vh auto 0; padding: 28px 32px 36px;
        background: var(--surface); border-radius: var(--r-sheet); }
      .login .icon-btn { background: var(--soft); }
    }
  `,
})
export class Login {
  private auth = inject(AuthStore);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private phoneInput = viewChild<ElementRef<HTMLInputElement>>('phoneInput');
  private codeInput = viewChild<ElementRef<HTMLInputElement>>('codeInput');
  private nameInput = viewChild<ElementRef<HTMLInputElement>>('nameInput');

  protected step = signal<Step>('phone');
  protected digits = signal('');
  protected busy = signal(false);
  /** Consent to the terms and privacy policy; the server records it at verification. */
  protected agreed = signal(false);
  protected error = signal('');
  protected demoCode = signal<string | undefined>(undefined);
  protected code = '';
  protected name = '';

  protected phoneValid = computed(() => /^\d{9}$/.test(this.digits()));
  protected phoneFull = computed(() => formatPhone('998' + this.digits()));
  protected phoneView = computed(() => formatPhone('998' + this.digits()).replace('+998', '').trim());

  protected telegram = signal(false);
  protected tgLink = signal('');
  protected tgOpened = signal(false);
  private tgTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    this.auth.loginOptions().then((o) => this.telegram.set(o.telegram));
    inject(DestroyRef).onDestroy(() => clearTimeout(this.tgTimer));
  }

  ngAfterViewInit() {
    this.phoneInput()?.nativeElement.focus();
  }

  async startTelegram() {
    if (!this.agreed()) return this.error.set('Shartlarga rozilik bering');
    this.busy.set(true);
    let res: { token: string; link: string };
    try {
      res = await this.auth.startTelegram();
    } catch (err) {
      this.busy.set(false);
      return this.error.set((err as Error).message);
    }
    this.busy.set(false);
    this.error.set('');
    this.tgLink.set(res.link);
    this.tgOpened.set(false);
    this.step.set('telegram');
    // On phones this opens the Telegram app straight away; the button stays for when it was blocked.
    if (res.link) window.open(res.link, '_blank', 'noopener');
    this.pollTelegram(res.token, Date.now() + TG_WAIT_MS);
  }

  private pollTelegram(token: string, until: number) {
    clearTimeout(this.tgTimer);
    this.tgTimer = setTimeout(async () => {
      if (this.step() !== 'telegram') return;
      const res = await this.auth.pollTelegram(token);
      if (this.step() !== 'telegram') return;
      if (res.error) return this.error.set(res.error);
      if (res.pending) {
        this.tgOpened.set(!!res.opened);
        if (Date.now() < until) this.pollTelegram(token, until);
        else this.error.set('Vaqt tugadi. Qaytadan urinib ko‘ring');
        return;
      }
      if (res.phone) this.digits.set(res.phone.replace(/^\+998/, ''));
      if (res.needsName) return this.go('name', () => this.nameInput());
      this.finish();
    }, TG_POLL_MS);
  }

  onPhone(value: string) {
    this.digits.set(value.replace(/\D/g, '').replace(/^998(?=\d{9})/, '').slice(0, 9));
    this.error.set('');
  }

  async sendCode() {
    if (!this.phoneValid()) return this.error.set('Raqamni to‘liq kiriting');
    if (!this.agreed()) return this.error.set('Shartlarga rozilik bering');
    this.busy.set(true);
    let res: { demoCode?: string };
    try {
      res = await this.auth.requestCode('+998' + this.digits());
    } catch (err) {
      this.busy.set(false);
      return this.error.set((err as Error).message);
    }
    this.busy.set(false);
    this.demoCode.set(res.demoCode);
    this.error.set('');
    this.go('code', () => this.codeInput());
  }

  async verify() {
    this.busy.set(true);
    const res = await this.auth.verify('+998' + this.digits(), this.code);
    this.busy.set(false);
    if (!res.ok) return this.error.set(res.error ?? 'Kod noto‘g‘ri. Qayta urinib ko‘ring');
    if (res.needsName) return this.go('name', () => this.nameInput());
    this.finish();
  }

  async register() {
    this.busy.set(true);
    try {
      await this.auth.register('+998' + this.digits(), this.name);
    } catch (err) {
      this.busy.set(false);
      return this.error.set((err as Error).message);
    }
    this.busy.set(false);
    this.finish();
  }

  changePhone() {
    clearTimeout(this.tgTimer);
    this.code = '';
    this.error.set('');
    this.go('phone', () => this.phoneInput());
  }

  back() {
    if (this.step() === 'phone') this.router.navigateByUrl('/');
    else this.changePhone();
  }

  private go(step: Step, focus: () => ElementRef<HTMLInputElement> | undefined) {
    this.step.set(step);
    setTimeout(() => focus()?.nativeElement.focus());
  }

  private finish() {
    const redirect = this.route.snapshot.queryParamMap.get('redirect');
    this.router.navigateByUrl(redirect && redirect.startsWith('/') && !redirect.startsWith('//') ? redirect : '/home');
  }
}

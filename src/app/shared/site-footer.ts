import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { REGIONS } from '../core/data/mock-data';
import { COMPANY } from '../core/legal-docs';
import { FOUNDER_COMMISSION, FOUNDER_MONTHS } from '../core/pricing';
import { Icon, IconName } from './icon';

/** Company details still holding a "[...]" placeholder are not shown. */
const filled = (v: string) => !!v && !v.startsWith('[');

/**
 * Site footer: why Escape is safe, region pages (internal links for search
 * engines), guest and host links, the legal documents and contacts.
 */
@Component({
  selector: 'app-site-footer',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <footer class="sf" aria-label="Sayt pastki qismi">
      <div class="sf__inner">
        <ul class="sf__trust" aria-label="Nega Escape">
          @for (t of trust; track t.title) {
            <li>
              <span class="sf__trust-icon"><app-icon [name]="t.icon" [size]="20" /></span>
              <span><strong>{{ t.title }}</strong><span>{{ t.text }}</span></span>
            </li>
          }
        </ul>

        <div class="sf__grid">
          <div class="sf__brand">
            <a routerLink="/home" class="sf__logo" aria-label="Escape — bosh sahifa">ESCAPE<span class="sf__dot" aria-hidden="true"></span></a>
            <p>Toshkent atrofidagi tekshirilgan dachalarni onlayn bron qilish. Narx oldindan aniq, pul uy egasiga mehmon kelgandan keyin o‘tadi.</p>
            @if (phone || telegram) {
              <div class="sf__contacts">
                @if (phone) { <a [href]="'tel:' + phone"><app-icon name="phone" [size]="16" /> {{ phone }}</a> }
                @if (telegram) { <a [href]="telegramUrl" target="_blank" rel="noopener"><app-icon name="share" [size]="16" /> Telegram</a> }
              </div>
            }
            <p class="sf__hours"><app-icon name="clock" [size]="14" /> Yordam har kuni 9:00–23:00</p>
          </div>

          <nav class="sf__col" aria-label="Hududlar">
            <h2 class="sf__title">Hududlar</h2>
            <ul>
              @for (r of regions; track r.id) {
                <li><a routerLink="/results" [queryParams]="{ region: r.id }">{{ r.name }} dachalari</a></li>
              }
            </ul>
          </nav>

          <nav class="sf__col" aria-label="Mehmonlarga">
            <h2 class="sf__title">Mehmonlarga</h2>
            <ul>
              <li><a routerLink="/results">Barcha dachalar</a></li>
              <li><a routerLink="/bonuses">Keshbek hamyoni</a></li>
              <li><a routerLink="/bookings">Bronlarim</a></li>
              <li><a routerLink="/legal/cancellation">Bekor qilish shartlari</a></li>
              <li><a routerLink="/legal/wheel">Omad barabani qoidalari</a></li>
            </ul>
          </nav>

          <nav class="sf__col" aria-label="Uy egalariga">
            <h2 class="sf__title">Uy egalariga</h2>
            <ul>
              <li><a routerLink="/host">Dachangizni joylang</a></li>
              <li><a routerLink="/legal/host-offer">Uy egalari ofertasi</a></li>
            </ul>
            <a routerLink="/host" class="sf__promo">
              <span class="sf__promo-pct">{{ founderPct }}%</span>
              <span><strong>Asoschi uy egasi</strong><span>Birinchi {{ founderMonths }} oy xizmat haqi atigi {{ founderPct }}%</span></span>
            </a>
          </nav>
        </div>

        <div class="sf__bottom">
          <p>© {{ year }} {{ companyName }}@if (tin) { · STIR {{ tin }} }</p>
          <nav class="sf__legal" aria-label="Hujjatlar">
            <a routerLink="/legal/terms">Foydalanish shartlari</a>
            <a routerLink="/legal/privacy">Maxfiylik siyosati</a>
          </nav>
        </div>
      </div>
    </footer>
  `,
  styles: `
    :host { display: block; }
    .sf { margin-top: 48px; background: #111; color: #d7d7d2; padding: 40px var(--gutter) calc(110px + env(safe-area-inset-bottom)); }
    .sf__inner { max-width: var(--wrap); margin: 0 auto; display: flex; flex-direction: column; gap: 32px; }
    .sf a { color: inherit; text-decoration: none; }
    .sf a:hover { color: #fff; }
    .sf a:focus-visible { outline: 2px solid var(--deal); outline-offset: 3px; border-radius: 4px; }

    .sf__trust { list-style: none; margin: 0; padding: 0 0 28px; display: grid; gap: 14px; border-bottom: 1px solid #2a2a2a; }
    .sf__trust li { display: flex; gap: 12px; align-items: flex-start; }
    .sf__trust li > span:last-child { display: flex; flex-direction: column; gap: 2px; font-size: 13.5px; color: #a3a39d; }
    .sf__trust strong { color: #fff; font-size: 15px; font-weight: 600; }
    .sf__trust-icon { flex: none; display: grid; place-items: center; width: 40px; height: 40px; border-radius: 12px; background: #1f1f1f; color: var(--deal); }

    .sf__grid { display: grid; gap: 28px; grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .sf__brand { grid-column: 1 / -1; display: flex; flex-direction: column; gap: 12px; max-width: 380px; }
    .sf__brand p { margin: 0; font-size: 14px; line-height: 1.55; color: #a3a39d; }
    .sf__logo { font-size: 22px; font-weight: 700; letter-spacing: 0.02em; color: #fff !important; display: inline-flex; align-items: flex-start; gap: 2px; }
    .sf__dot { width: 7px; height: 7px; border-radius: 50%; border: 1.5px solid currentColor; margin-top: 2px; }
    .sf__contacts { display: flex; flex-wrap: wrap; gap: 8px; }
    .sf__contacts a { display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 14px; border-radius: 99px; background: #1f1f1f; font-size: 14px; font-weight: 500; }
    .sf__hours { display: flex; align-items: center; gap: 6px; font-size: 13px !important; }

    .sf__title { margin: 0 0 12px; font-size: 13px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.06em; color: #fff; }
    .sf__col ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; font-size: 14px; }
    .sf__col:last-child { grid-column: 1 / -1; }
    .sf__promo { margin-top: 16px; display: flex; gap: 12px; align-items: center; padding: 12px 14px; border-radius: 14px; background: #1f1f1f; max-width: 320px; }
    .sf__promo-pct { flex: none; display: grid; place-items: center; width: 44px; height: 44px; border-radius: 12px; background: var(--deal); color: #141414; font-weight: 700; font-size: 15px; }
    .sf__promo > span:last-child { display: flex; flex-direction: column; font-size: 12.5px; color: #a3a39d; }
    .sf__promo strong { color: #fff; font-size: 14px; }

    .sf__bottom { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 10px 24px; padding-top: 20px; border-top: 1px solid #2a2a2a; font-size: 13px; color: #8a8a85; }
    .sf__bottom p { margin: 0; }
    .sf__legal { display: flex; flex-wrap: wrap; gap: 8px 20px; }

    @media (min-width: 720px) {
      .sf__trust { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 20px; }
    }
    @media (min-width: 1024px) {
      .sf { padding: 56px var(--wrap-pad) 32px; }
      .sf__grid { grid-template-columns: 1.4fr 1fr 1fr 1.2fr; gap: 40px; }
      .sf__brand, .sf__col:last-child { grid-column: auto; }
    }
  `,
})
export class SiteFooter {
  protected readonly regions = REGIONS;
  protected readonly year = new Date().getFullYear();
  protected readonly founderPct = Math.round(FOUNDER_COMMISSION * 100);
  protected readonly founderMonths = FOUNDER_MONTHS;
  protected readonly phone = filled(COMPANY.phone) ? COMPANY.phone : '';
  protected readonly telegram = filled(COMPANY.telegram) ? COMPANY.telegram : '';
  protected readonly telegramUrl = 'https://t.me/' + this.telegram.replace(/^@|^https?:\/\/t\.me\//, '');
  protected readonly companyName = filled(COMPANY.name) ? COMPANY.name : 'Escape';
  protected readonly tin = filled(COMPANY.tin) ? COMPANY.tin : '';
  protected readonly trust: { icon: IconName; title: string; text: string }[] = [
    { icon: 'shield-check' as IconName, title: 'Tekshirilgan dachalar', text: 'Har bir dachani jamoamiz ko‘rib chiqadi' },
    { icon: 'key', title: 'Pul kelgandan keyin o‘tadi', text: 'Uy egasi pulni kelish kodingizdan keyin oladi' },
    { icon: 'check', title: 'To‘liq qaytarish', text: 'Uy egasi bekor qilsa, pulingiz to‘liq qaytadi' },
  ];
}

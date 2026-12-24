import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MAX_REDEEM_SHARE, TIERS, WELCOME_BONUS, pct } from '../core/loyalty';
import { PointsEntry } from '../core/models';
import { LoyaltyStore } from '../core/state/loyalty.store';
import { Icon, IconName } from '../shared/icon';
import { LongDatePipe, SumPipe } from '../shared/pipes';

/** Example stay price for the "how much do I get" line. */
const EXAMPLE = 3_000_000;

@Component({
  selector: 'app-bonuses',
  imports: [RouterLink, Icon, SumPipe, LongDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <main class="page page--tabs cb">
      <header class="page-head cb__head">
        <h1 class="h1">Keshbek</h1>
        <p class="muted">Har bronda {{ first }} dan {{ last }} gacha pul hamyoningizga qaytadi</p>
      </header>

      <div class="cb__top">
        <section class="cb-wallet" aria-label="Hamyon">
          <div class="cb-wallet__row">
            <span class="cb-wallet__label"><app-icon name="wallet" [size]="18" /> Hamyon</span>
            <span class="pill pill--light">{{ p().tier.name }} · {{ rate() }}</span>
          </div>
          <p class="cb-wallet__balance">{{ loyalty.balance() | sum }}</p>
          @if (loyalty.account().pending) {
            <p class="cb-wallet__pending"><app-icon name="clock" [size]="15" /> {{ loyalty.account().pending | sum }} dam olishdan keyin tushadi</p>
          }
          <div class="progress progress--dark" role="progressbar" aria-label="Keyingi darajagacha"
            [attr.aria-valuenow]="round(p().ratio * 100)" aria-valuemin="0" aria-valuemax="100">
            <span class="progress__bar" [style.width.%]="p().ratio * 100"></span>
          </div>
          <p class="cb-wallet__next">
            @if (p().next; as next) {
              Yana {{ p().remaining }} ta dam olish — keshbek {{ pctOf(next.rate) }} bo‘ladi
            } @else {
              Eng yuqori daraja: har bronda {{ last }}
            }
          </p>
          <a class="btn btn--light" routerLink="/home">Dacha tanlash</a>
        </section>

        <ol class="cb-how" aria-label="Qanday ishlaydi">
          @for (s of steps; track s.title) {
            <li class="cb-how__card">
              <span class="cb-how__icon" [style.background]="s.tint"><app-icon [name]="s.icon" [size]="22" /></span>
              <h2 class="cb-how__title">{{ s.title }}</h2>
              <p class="cb-how__text">{{ s.text }}</p>
            </li>
          }
        </ol>
      </div>

      <section class="section" aria-labelledby="lv-h">
        <h2 class="section__title" id="lv-h">Har keyingi bron bilan foiz oshadi</h2>
        <ol class="cb-ladder" [style.grid-template-columns]="'repeat(' + tiers.length + ', minmax(0, 1fr))'">
          @for (t of tiers; track t.id; let i = $index) {
            <li class="cb-ladder__step" [class.is-now]="t.id === p().tier.id" [class.is-done]="t.min < p().tier.min">
              <span class="cb-ladder__bar" [style.height.%]="40 + (i * 60) / (tiers.length - 1)">
                <strong>{{ pctOf(t.rate) }}</strong>
                @if (t.id === p().tier.id) { <span class="cb-ladder__you">Siz</span> }
              </span>
              <span class="cb-ladder__name">{{ t.name }}</span>
              <span class="meta">{{ i === tiers.length - 1 ? i + 1 + '-bron va keyin' : i + 1 + '-bron' }}</span>
            </li>
          }
        </ol>
        <p class="meta cb__example">
          Masalan, {{ example | sum }}lik bronda: birinchi marta {{ cash(tiers[0].rate) | sum }}, {{ tiers.length }}-brondan boshlab {{ cash(tiers[tiers.length - 1].rate) | sum }} qaytadi.
        </p>
      </section>

      <div class="cb__bottom">
        <section class="section" aria-labelledby="hist-h">
          <h2 class="section__title" id="hist-h">Hamyon tarixi</h2>
          @if (loyalty.account().history.length) {
            <ul class="list-card">
              @for (e of loyalty.account().history; track e.id) {
                <li class="list-row">
                  <span class="list-row__icon"><app-icon [name]="icon(e)" [size]="18" /></span>
                  <span class="list-row__main">
                    <span>{{ e.title }}</span>
                    <span class="meta">{{ label(e) }} · {{ e.date | longDate }}</span>
                  </span>
                  <span class="points" [class.points--minus]="e.kind === 'spent'" [class.points--pending]="e.kind === 'pending'">
                    {{ e.kind === 'spent' ? '−' : '+' }}{{ e.points | sum }}
                  </span>
                </li>
              }
            </ul>
          } @else {
            <p class="muted">Hali harakat yo‘q</p>
          }
        </section>

        <section class="section" aria-labelledby="faq-h">
          <h2 class="section__title" id="faq-h">Savollar</h2>
          <div class="cb-faq">
            @for (f of faq; track f.q) {
              <details>
                <summary>{{ f.q }}</summary>
                <p>{{ f.a }}</p>
              </details>
            }
          </div>
          <p class="meta">Batafsil: <a routerLink="/legal/terms">foydalanuvchi ofertasi</a>, 10-bo‘lim.</p>
        </section>
      </div>
    </main>
  `,
  styles: `
    .cb__head p { margin: 4px 0 0; }
    .cb__top { display: grid; gap: 16px; margin-top: 8px; }
    .cb-wallet { position: relative; display: grid; gap: 10px; align-content: start; padding: 22px; border-radius: 28px;
      background: var(--ink); color: var(--on-ink); overflow: hidden; }
    .cb-wallet::after { content: ''; position: absolute; right: -60px; top: -60px; width: 200px; height: 200px; border-radius: 50%;
      background: radial-gradient(circle, rgb(255 255 255 / 0.12), transparent 70%); }
    .cb-wallet__row { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .cb-wallet__label { display: inline-flex; gap: 8px; align-items: center; opacity: 0.8; }
    .cb-wallet__balance { margin: 6px 0 0; font-size: 38px; font-weight: 600; letter-spacing: -0.03em; line-height: 1.1; }
    .cb-wallet__pending { display: flex; gap: 6px; align-items: center; margin: 0; opacity: 0.75; font-size: 14px; }
    .cb-wallet__next { margin: 0; font-size: 14px; opacity: 0.85; }
    .cb-wallet .btn { justify-self: start; margin-top: 6px; }
    .btn--light { background: var(--on-ink); color: var(--ink); }
    .cb-how { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
    .cb-how__card { background: var(--surface); border-radius: 24px; padding: 18px; display: grid; gap: 6px; align-content: start; }
    .cb-how__icon { display: grid; place-items: center; width: 46px; height: 46px; border-radius: 14px; color: #141414; margin-bottom: 4px; }
    .cb-how__title { margin: 0; font-size: 16px; font-weight: 600; }
    .cb-how__text { margin: 0; color: var(--muted); font-size: 14px; line-height: 1.5; }
    .cb-ladder { list-style: none; margin: 0; padding: 18px 16px 14px; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr));
      gap: 8px; align-items: end; background: var(--surface); border-radius: 24px; }
    .cb-ladder__step { display: grid; gap: 4px; justify-items: center; text-align: center; height: 220px; grid-template-rows: 1fr auto auto; }
    .cb-ladder__bar { align-self: end; position: relative; width: 100%; max-width: 180px; border-radius: 14px 14px 6px 6px;
      background: var(--soft); display: grid; place-items: start center; padding-top: 10px; }
    .cb-ladder__bar strong { font-size: 18px; font-weight: 600; }
    .is-done .cb-ladder__bar { background: color-mix(in srgb, var(--ink) 18%, var(--soft)); }
    .is-now .cb-ladder__bar { background: var(--ink); color: var(--on-ink); }
    .cb-ladder__you { position: absolute; top: -26px; font-size: 12px; padding: 2px 8px; border-radius: 99px; background: var(--ink); color: var(--on-ink); }
    .cb-ladder__name { font-weight: 500; font-size: 14px; margin-top: 4px; }
    .cb__example { margin: 12px 0 0; }
    .cb-faq { background: var(--surface); border-radius: 24px; padding: 4px 18px; margin-bottom: 12px; }
    .cb-faq details + details { border-top: 1px solid var(--border); }
    .cb-faq summary { cursor: pointer; padding: 14px 0; font-weight: 500; list-style: none; }
    .cb-faq summary::-webkit-details-marker { display: none; }
    .cb-faq p { margin: 0 0 14px; color: var(--muted); line-height: 1.5; }
    @media (min-width: 720px) {
      .cb-how { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    }
    @media (min-width: 1100px) {
      .cb__top { grid-template-columns: minmax(320px, 0.9fr) 2fr; gap: 20px; }
      .cb-how__card { padding: 22px; }
      .cb__bottom { display: grid; grid-template-columns: 1.2fr 1fr; gap: 32px; align-items: start; }
      .cb-ladder { padding: 28px 28px 20px; gap: 16px; }
      .cb-ladder__step { height: 260px; }
    }
  `,
})
export class Bonuses {
  protected loyalty = inject(LoyaltyStore);
  protected readonly tiers = TIERS;
  protected readonly first = pct(TIERS[0].rate);
  protected readonly last = pct(TIERS[TIERS.length - 1].rate);
  protected readonly example = EXAMPLE;
  protected readonly pctOf = pct;
  protected p = this.loyalty.progress;
  protected rate = computed(() => pct(this.loyalty.rate()));

  protected readonly steps: { icon: IconName; tint: string; title: string; text: string }[] = [
    { icon: 'check', tint: '#fde9c8', title: 'Dam oling', text: 'Keshbek dam olish yakunlangach hamyoningizga tushadi. Bron bekor qilinsa, keshbek berilmaydi.' },
    { icon: 'trending-up', tint: '#d9e8ff', title: 'Foiz oshib boradi', text: `Birinchi bronda ${this.first}, har keyingisida 1% ko‘proq — ${TIERS.length}-brondan boshlab ${this.last}.` },
    { icon: 'wallet', tint: '#d6f2dc', title: 'Keyingi bronda ishlating', text: `Hamyondagi pul keyingi bronning ${pct(MAX_REDEEM_SHARE)} igacha qismini to‘laydi. Ro‘yxatdan o‘tganda ${WELCOME_BONUS.toLocaleString('ru-RU')} so‘m sovg‘a.` },
  ];

  protected readonly faq = [
    { q: 'Keshbek qachon tushadi?', a: 'Uy egasi kelganingizni tasdiqlaganda yoki ketish kunida avtomatik. Shu paytgacha u “kutilmoqda” bo‘lib turadi.' },
    { q: 'Qancha ishlatsam bo‘ladi?', a: `Har bir bronning ${pct(MAX_REDEEM_SHARE)} igacha. Bron oynasida “Keshbekdan to‘lash” yoqilgan bo‘lsa, summa avtomatik ayriladi.` },
    { q: 'Bronni bekor qilsam-chi?', a: 'Bu bron uchun keshbek berilmaydi. Hamyondan ishlatilgan pul karta bilan bir xil ulushda qaytariladi.' },
    { q: 'Naqd pulga yechsa bo‘ladimi?', a: 'Yo‘q: keshbek faqat Escape’dagi bronlar uchun chegirma, uni boshqa shaxsga o‘tkazib ham bo‘lmaydi.' },
  ];

  round(v: number) {
    return Math.round(v);
  }

  cash(rate: number) {
    return Math.round((EXAMPLE * rate) / 100) * 100;
  }

  icon(e: PointsEntry): IconName {
    return e.kind === 'spent' ? 'credit-card' : e.kind === 'pending' ? 'clock' : e.kind === 'bonus' ? 'gift' : 'wallet';
  }

  label(e: PointsEntry) {
    return { earned: 'Keshbek', spent: 'Bronga ishlatildi', pending: 'Kutilmoqda', bonus: 'Sovg‘a' }[e.kind];
  }
}

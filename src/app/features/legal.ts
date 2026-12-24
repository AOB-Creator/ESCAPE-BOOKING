import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LEGAL_DOCS, LEGAL_DRAFT, LegalId } from '../core/legal-docs';
import { Icon } from '../shared/icon';
import { SiteHeader } from '../shared/site-header';
import { LongDatePipe } from '../shared/pipes';

const ORDER: LegalId[] = ['terms', 'privacy', 'cancellation', 'wheel', 'host-offer'];

/** /legal/:id — terms, privacy policy, host offer, cancellation policy. Public. */
@Component({
  selector: 'app-legal',
  imports: [RouterLink, Icon, LongDatePipe, SiteHeader],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-site-header />
    <main class="page legal">
      <header class="topbar only-mobile">
        <button type="button" class="icon-btn" aria-label="Orqaga" (click)="back()">
          <app-icon name="chevron-left" [size]="22" />
        </button>
      </header>

      @if (doc(); as d) {
        <div class="legal__grid">
        <nav class="legal__side" aria-label="Hujjatlar">
          <p class="meta legal__side-title">Hujjatlar</p>
          @for (o of all; track o.id) {
            <a class="legal__link" [routerLink]="['/legal', o.id]" [class.is-active]="o.id === d.id" [attr.aria-current]="o.id === d.id ? 'page' : null">
              <app-icon name="info" [size]="16" /> {{ o.title }}
            </a>
          }
        </nav>
        <article>
          <h1 class="h1">{{ d.title }}</h1>
          <p class="meta">Tahrir: {{ d.version | longDate }}</p>
          @if (draft) {
            <p class="legal__draft meta" role="note">
              <app-icon name="info" [size]="16" /> Loyiha matni: yurist tekshiruvidan so‘ng rasmiy kuchga kiradi.
            </p>
          }
          <p class="legal__intro">{{ d.intro }}</p>
          @for (s of d.sections; track s.title) {
            <section class="legal__section">
              <h2 class="h3">{{ s.title }}</h2>
              @for (p of s.body; track $index) {
                @if (p.startsWith('• ')) {
                  <p class="legal__li">{{ p.slice(2) }}</p>
                } @else {
                  <p>{{ p }}</p>
                }
              }
            </section>
          }
        </article>
        </div>
        <nav class="legal__nav" aria-label="Boshqa hujjatlar">
          @for (o of others(); track o.id) {
            <a class="chip" [routerLink]="['/legal', o.id]">{{ o.title }}</a>
          }
        </nav>
      } @else {
        <h1 class="h1">Hujjat topilmadi</h1>
      }
    </main>
  `,
  styles: `
    .legal article { max-width: 680px; }
    .legal .h1 { margin: 8px 0 4px; }
    .legal__draft { display: flex; gap: 8px; align-items: center; background: var(--soft); border-radius: 14px; padding: 10px 12px; margin: 14px 0 0; }
    .legal__intro { margin: 18px 0 8px; line-height: 1.55; }
    .legal__section { margin-top: 22px; }
    .legal__section .h3 { margin: 0 0 8px; }
    .legal__section p { margin: 0 0 8px; line-height: 1.55; }
    .legal__li { position: relative; padding-left: 18px; }
    .legal__li::before { content: ''; position: absolute; left: 4px; top: 0.7em; width: 5px; height: 5px; border-radius: 50%; background: currentColor; }
    .legal__nav { display: flex; flex-wrap: wrap; gap: 8px; margin: 32px 0 24px; }
    .legal__side { display: none; }
    @media (min-width: 1100px) {
      .legal__grid { display: grid; grid-template-columns: 300px minmax(0, 760px); gap: 56px; align-items: start; }
      .legal__side { display: grid; gap: 4px; position: sticky; top: 100px; background: var(--surface); border-radius: 24px; padding: 14px; }
      .legal__side-title { margin: 4px 10px 6px; }
      .legal__link { display: flex; gap: 10px; align-items: center; padding: 10px 12px; border-radius: 14px; color: var(--text); text-decoration: none; font-size: 14.5px; }
      .legal__link:hover { background: var(--soft); }
      .legal__link.is-active { background: var(--ink); color: var(--on-ink); }
      .legal__nav { display: none; }
      .legal .h1 { margin-top: 0; }
    }
  `,
})
export class Legal {
  readonly id = input<string>('');
  private location = inject(Location);
  private router = inject(Router);
  protected readonly draft = LEGAL_DRAFT;
  protected doc = computed(() => LEGAL_DOCS[this.id() as LegalId]);
  protected readonly all = ORDER.map((x) => LEGAL_DOCS[x]);
  protected others = computed(() => ORDER.filter((x) => x !== this.id()).map((x) => LEGAL_DOCS[x]));

  back() {
    if (history.length > 1) this.location.back();
    else this.router.navigateByUrl('/');
  }
}

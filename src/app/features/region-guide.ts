import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { REGIONS } from '../core/data/mock-data';
import { RegionPage } from '../core/region-guides';
import { Icon } from '../shared/icon';
import { SumPipe } from '../shared/pipes';

/** Top of a region page: heading, opening paragraph and key figures. */
@Component({
  selector: 'app-region-intro',
  imports: [Icon, SumPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let p = page();
    <section class="ri" aria-labelledby="ri-h">
      <img class="ri__photo" [src]="photo()" alt="" />
      <div class="ri__body">
        <p class="ri__eyebrow">Hudud</p>
        <h1 class="ri__title" id="ri-h">{{ p.guide.h1 }}</h1>
        <p class="ri__lead">{{ p.guide.lead }}</p>
        <ul class="ri__facts">
          <li><app-icon name="car" [size]="16" /> Toshkentdan {{ p.km }} km</li>
          @if (p.count) {
            <li><app-icon name="home" [size]="16" /> {{ p.count }} ta e’lon</li>
            <li><app-icon name="coins" [size]="16" /> kechasi {{ p.minPrice | sum }} dan</li>
          }
        </ul>
        @if (p.perks.length) {
          <ul class="ri__perks" aria-label="Ko‘p uchraydigan qulayliklar">
            @for (x of p.perks; track x.id) { <li>{{ x.label }} <span>{{ x.n }}</span></li> }
          </ul>
        }
      </div>
    </section>
  `,
  styles: `
    .ri { display: grid; background: var(--surface); border-radius: var(--r-card); overflow: hidden; margin-bottom: 18px; }
    .ri__photo { width: 100%; height: 160px; object-fit: cover; display: block; background: var(--soft); }
    .ri__body { padding: 18px; display: flex; flex-direction: column; gap: 10px; }
    .ri__eyebrow { margin: 0; font-size: 12.5px; font-weight: 500; color: var(--muted); text-transform: uppercase; letter-spacing: 0.05em; }
    .ri__title { margin: 0; font-size: 26px; line-height: 1.15; font-weight: 600; letter-spacing: -0.02em; }
    .ri__lead { margin: 0; line-height: 1.55; color: var(--text); max-width: 70ch; }
    .ri__facts { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 8px 18px; font-size: 14px; color: var(--muted); }
    .ri__facts li { display: inline-flex; align-items: center; gap: 6px; }
    .ri__perks { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
    .ri__perks li { display: inline-flex; align-items: center; gap: 6px; padding: 5px 6px 5px 12px; border-radius: 99px; background: var(--soft); font-size: 13.5px; }
    .ri__perks span { min-width: 22px; padding: 0 6px; border-radius: 99px; background: var(--surface); text-align: center; font-size: 12px; font-weight: 600; }
    @media (min-width: 760px) {
      .ri { grid-template-columns: 300px minmax(0, 1fr); }
      .ri__photo { height: 100%; min-height: 220px; }
      .ri__body { padding: 24px 28px; }
      .ri__title { font-size: 32px; }
    }
  `,
})
export class RegionIntro {
  readonly page = input.required<RegionPage>();
  protected photo = computed(() => REGIONS.find((r) => r.id === this.page().id)?.photo ?? '');
}

/** Below the listings: what the region is known for, season, the road, questions, other regions. */
@Component({
  selector: 'app-region-more',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let p = page();
    <section class="rm" aria-labelledby="rm-h">
      <h2 class="rm__title" id="rm-h">{{ p.name }} haqida</h2>
      <ul class="rm__grid">
        @for (h of p.guide.highlights; track h.title) {
          <li class="rm__card"><h3>{{ h.title }}</h3><p>{{ h.text }}</p></li>
        }
      </ul>
      <div class="rm__info">
        <div><h3><app-icon name="calendar" [size]="18" /> Qachon borish kerak</h3><p>{{ p.guide.season }}</p></div>
        <div><h3><app-icon name="car" [size]="18" /> Yo‘l</h3><p>{{ p.guide.road }}</p></div>
      </div>

      <h2 class="rm__title rm__title--faq">Ko‘p beriladigan savollar</h2>
      <div class="rm__faq">
        @for (f of p.faq; track f.q; let first = $first) {
          <details [open]="first">
            <summary>{{ f.q }} <app-icon name="chevron-down" [size]="18" /></summary>
            <p>{{ f.a }}</p>
          </details>
        }
      </div>

      <nav class="rm__other" aria-label="Boshqa hududlar">
        <h2 class="rm__title">Boshqa hududlar</h2>
        <ul>
          @for (r of others(); track r.id) {
            <li>
              <a [routerLink]="['/results']" [queryParams]="{ region: r.id }">
                <img [src]="r.photo" alt="" loading="lazy" />
                <span><strong>{{ r.name }}</strong><span class="meta">Toshkentdan {{ r.fromTashkentKm }} km</span></span>
              </a>
            </li>
          }
        </ul>
      </nav>
    </section>
  `,
  styles: `
    .rm { margin-top: 36px; display: flex; flex-direction: column; gap: 16px; }
    .rm h3 { margin: 0 0 4px; font-size: 16px; font-weight: 600; display: flex; align-items: center; gap: 8px; }
    .rm p { margin: 0; line-height: 1.55; }
    .rm__title { margin: 0; font-size: 22px; font-weight: 600; letter-spacing: -0.01em; }
    .rm__title--faq { margin-top: 12px; }
    .rm__grid { list-style: none; margin: 0; padding: 0; display: grid; gap: 12px; }
    .rm__card { background: var(--surface); border-radius: var(--r-card); padding: 18px; }
    .rm__card p { color: var(--muted); }
    .rm__info { display: grid; gap: 12px; }
    .rm__info > div { background: var(--surface); border-radius: var(--r-card); padding: 18px; }
    .rm__faq { background: var(--surface); border-radius: var(--r-card); padding: 4px 18px; }
    .rm__faq details { border-top: 1px solid var(--border); }
    .rm__faq details:first-child { border-top: 0; }
    .rm__faq summary { list-style: none; cursor: pointer; padding: 16px 0; font-weight: 500; display: flex; justify-content: space-between; gap: 12px; }
    .rm__faq summary::-webkit-details-marker { display: none; }
    .rm__faq summary app-icon { flex: none; transition: transform 0.15s; }
    .rm__faq details[open] summary app-icon { transform: rotate(180deg); }
    .rm__faq details p { padding: 0 0 16px; color: var(--muted); max-width: 80ch; }
    .rm__other { display: flex; flex-direction: column; gap: 12px; margin-top: 12px; }
    .rm__other ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .rm__other a { display: flex; align-items: center; gap: 12px; padding: 8px; border-radius: 18px; background: var(--surface); color: var(--text); }
    .rm__other a:hover { box-shadow: inset 0 0 0 1px var(--text); }
    .rm__other img { width: 56px; height: 56px; border-radius: 12px; object-fit: cover; background: var(--soft); flex: none; }
    .rm__other a > span { display: flex; flex-direction: column; min-width: 0; }
    .rm__other strong { font-weight: 500; }
    @media (min-width: 760px) {
      .rm__grid { grid-template-columns: repeat(3, 1fr); }
      .rm__info { grid-template-columns: 1fr 1fr; }
      .rm__other ul { grid-template-columns: repeat(4, 1fr); }
    }
  `,
})
export class RegionMore {
  readonly page = input.required<RegionPage>();
  protected others = computed(() => REGIONS.filter((r) => r.id !== this.page().id));
}

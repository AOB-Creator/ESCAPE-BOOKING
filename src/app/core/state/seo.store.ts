import { DOCUMENT } from '@angular/common';
import { Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { PHOTOS } from '../data/mock-data';
import { PageSeo, SITE_NAME, siteJsonLd } from '../seo';

interface RouteSeo {
  description?: string;
  noindex?: boolean;
}

const DEFAULT_DESCRIPTION =
  'Chimyon, Chorvoq, Bo‘stonliq va Zomindagi tekshirilgan dachalarni onlayn bron qiling: narxlar so‘mda, xavfsiz to‘lov, har bronda 1–3% keshbek.';

/**
 * Keeps the page's title, description, canonical link, Open Graph tags (Telegram and other
 * link previews) and schema.org data in step with the route. Pages with their own data
 * (a dacha, a region) call `set()` once it has loaded.
 */
@Injectable({ providedIn: 'root' })
export class SeoStore {
  private doc = inject(DOCUMENT);
  private meta = inject(Meta);
  private title = inject(Title);
  private router = inject(Router);
  readonly origin = this.doc.location.origin;

  constructor() {
    this.router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => this.fromRoute());
  }

  private fromRoute() {
    let snap: ActivatedRouteSnapshot | null = this.router.routerState.snapshot.root;
    let seo: RouteSeo = {};
    while (snap) {
      seo = { ...seo, ...(snap.data['seo'] as RouteSeo | undefined) };
      snap = snap.firstChild;
    }
    const path = this.router.url.split(/[?#]/)[0];
    this.apply(
      {
        title: this.title.getTitle(),
        description: seo.description ?? DEFAULT_DESCRIPTION,
        url: this.origin + path,
        jsonLd: path === '/home' ? siteJsonLd(this.origin) : undefined,
      },
      !!seo.noindex,
    );
  }

  /** Page-specific values; the page stays indexable. */
  set(page: PageSeo) {
    this.apply(page, false);
  }

  private apply(p: PageSeo, noindex: boolean) {
    this.title.setTitle(p.title);
    const image = p.image ?? PHOTOS.chimyon;
    const tags: [string, string, string][] = [
      ['name', 'description', p.description],
      ['name', 'robots', noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'],
      ['property', 'og:type', 'website'],
      ['property', 'og:site_name', SITE_NAME],
      ['property', 'og:locale', 'uz_UZ'],
      ['property', 'og:title', p.title],
      ['property', 'og:description', p.description],
      ['property', 'og:url', p.url],
      ['property', 'og:image', image],
      ['name', 'twitter:card', 'summary_large_image'],
    ];
    for (const [attr, key, content] of tags) this.meta.updateTag({ [attr]: key, content }, `${attr}="${key}"`);

    let link = this.doc.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.doc.createElement('link');
      link.rel = 'canonical';
      this.doc.head.appendChild(link);
    }
    link.href = p.url;

    this.doc.getElementById('seo-ld')?.remove();
    if (p.jsonLd?.length && !noindex) {
      const s = this.doc.createElement('script');
      s.type = 'application/ld+json';
      s.id = 'seo-ld';
      s.textContent = JSON.stringify(p.jsonLd.length === 1 ? p.jsonLd[0] : p.jsonLd);
      this.doc.head.appendChild(s);
    }
  }
}

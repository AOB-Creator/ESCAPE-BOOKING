import { and, eq, sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { REGION_NAMES } from '../../../src/app/core/data/mock-data';
import { fuzzPoint } from '../../../src/app/core/geo';
import type { Dacha, RegionId } from '../../../src/app/core/models';
import { regionJsonLd, regionMeta, regionPage } from '../../../src/app/core/region-guides';
import { PageSeo, absolute, dachaSeo } from '../../../src/app/core/seo';
import { formatSum } from '../../../src/app/core/util/format';
import { dachas } from '../db/schema';
import { toDacha } from '../lib/mappers';

const LEGAL = ['terms', 'privacy', 'cancellation', 'host-offer'];
const ID = /^[\w-]{1,64}$/;

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Puts a page's tags into the app's index.html, and a plain-text copy of the page for crawlers that run no script. */
export function renderPage(html: string, p: PageSeo, body: string, noindex = false): string {
  const head = [
    `<title>${esc(p.title)}</title>`,
    `<meta name="description" content="${esc(p.description)}" />`,
    `<meta name="robots" content="${noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}" />`,
    `<link rel="canonical" href="${esc(p.url)}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="Escape" />`,
    `<meta property="og:locale" content="uz_UZ" />`,
    `<meta property="og:title" content="${esc(p.title)}" />`,
    `<meta property="og:description" content="${esc(p.description)}" />`,
    `<meta property="og:url" content="${esc(p.url)}" />`,
    ...(p.image ? [`<meta property="og:image" content="${esc(p.image)}" />`] : []),
    `<meta name="twitter:card" content="summary_large_image" />`,
    ...(p.jsonLd?.length && !noindex
      ? [`<script type="application/ld+json" id="seo-ld">${JSON.stringify(p.jsonLd).replace(/</g, '\\u003c')}</script>`]
      : []),
  ].join('\n    ');
  return html
    .replace(/<title>[\s\S]*?<\/title>/, '')
    .replace(/<meta name="description"[^>]*>/, '')
    .replace(/\s*<meta (?:property="og:[^"]+"|name="twitter:[^"]+"|name="robots")[^>]*>/g, '')
    .replace(/\s*<link rel="canonical"[^>]*>/g, '')
    .replace('</head>', `    ${head}\n  </head>`)
    .replace(/<app-root>\s*<\/app-root>/, `<app-root>${body}</app-root>`);
}

function dachaBody(d: Dacha, origin: string, others: Dacha[]): string {
  const region = REGION_NAMES[d.region];
  const photo = d.photos[0] ? `<img src="${esc(absolute(origin, d.photos[0]))}" alt="${esc(d.name)}" width="640" />` : '';
  const more = others.length
    ? `<h2>${esc(region)}dagi boshqa dachalar</h2><ul>${others.map((o) => `<li><a href="/dacha/${esc(o.id)}">${esc(o.name)}</a> — kechasi ${esc(formatSum(o.pricePerNight))} dan</li>`).join('')}</ul>`
    : '';
  return `<main><nav><a href="/home">Dachalar</a> › <a href="/results?region=${d.region}">${esc(region)}</a> › ${esc(d.name)}</nav><h1>${esc(d.name)}</h1><p>${esc(d.village)}, ${esc(region)} · ${d.maxGuests} kishigacha · ${d.bedrooms} yotoqxona</p>${photo}<p>Kechasi ${esc(formatSum(d.pricePerNight))} dan, juma–shanba ${esc(formatSum(d.weekendPrice))}.</p><p>${esc(d.description)}</p>${more}<p><a href="/results?region=${d.region}">${esc(region)}dagi barcha dachalar</a></p></main>`;
}

/**
 * For search engines and link previews (Telegram, WhatsApp, Facebook): the site's robots.txt and
 * sitemap, and dacha pages with their tags already in the HTML. Caddy sends /robots.txt,
 * /sitemap.xml and /dacha/* here; the app's index.html is read from the site container.
 */
export async function seoRoutes(app: FastifyInstance) {
  const { db, config } = app.deps;
  const origin = config.appUrl;
  let cached: { html: string; at: number } | null = null;

  async function indexHtml(): Promise<string> {
    if (config.indexHtml) return config.indexHtml;
    if (cached && Date.now() - cached.at < 60_000) return cached.html;
    try {
      const res = await fetch(config.siteIndexUrl, { signal: AbortSignal.timeout(3000) });
      if (!res.ok) throw new Error(`index.html: HTTP ${res.status}`);
      cached = { html: await res.text(), at: Date.now() };
    } catch (err) {
      if (!cached) throw err;
      app.log.warn({ err }, 'index.html could not be refreshed; serving the last copy');
    }
    return cached.html;
  }

  app.get('/robots.txt', async (_req, reply) => {
    reply.type('text/plain; charset=utf-8').header('Cache-Control', 'public, max-age=3600');
    return [
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/',
      'Disallow: /login',
      'Disallow: /profile',
      'Disallow: /bookings',
      'Disallow: /favorites',
      'Disallow: /bonuses',
      'Disallow: /host',
      'Disallow: /admin',
      '',
      `Sitemap: ${origin}/sitemap.xml`,
      '',
    ].join('\n');
  });

  app.get('/sitemap.xml', async (_req, reply) => {
    const rows = await db
      .select({ id: dachas.id, region: dachas.region, updatedAt: dachas.updatedAt })
      .from(dachas)
      .where(eq(dachas.status, 'published'))
      .orderBy(dachas.createdAt);
    const regions = [...new Set(rows.map((r) => r.region))].filter((r) => r in REGION_NAMES);
    const url = (loc: string, priority: string, lastmod?: Date) =>
      `  <url><loc>${esc(origin + loc)}</loc>${lastmod ? `<lastmod>${lastmod.toISOString().slice(0, 10)}</lastmod>` : ''}<priority>${priority}</priority></url>`;
    const urls = [
      url('/home', '1.0'),
      url('/results', '0.8'),
      ...regions.map((r) => url(`/results?region=${r}`, '0.8')),
      ...rows.map((r) => url(`/dacha/${r.id}`, '0.9', r.updatedAt)),
      ...LEGAL.map((l) => url(`/legal/${l}`, '0.2')),
    ];
    reply.type('application/xml; charset=utf-8').header('Cache-Control', 'public, max-age=3600');
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
  });

  /** /results?region=chimyon: the region's copy, figures, questions and listings. */
  app.get<{ Params: { id: string } }>('/region/:id', async (req, reply) => {
    const html = await indexHtml();
    reply.type('text/html; charset=utf-8').header('Cache-Control', 'no-cache');
    const id = req.params.id as RegionId;
    if (!Object.hasOwn(REGION_NAMES, id)) {
      reply.code(404);
      return renderPage(html, { title: 'Hudud topilmadi · Escape', description: 'Bunday hudud yo‘q.', url: `${origin}/results` }, '', true);
    }
    const rows = await db.select().from(dachas).where(eq(dachas.status, 'published')).orderBy(dachas.createdAt);
    const all = rows.map(toDacha);
    const page = regionPage(id, all);
    const url = `${origin}/results?region=${id}`;
    const list = all
      .filter((d) => d.region === id)
      .map((d) => `<li><a href="/dacha/${esc(d.id)}">${esc(d.name)}</a> — ${esc(d.village)}, ${d.maxGuests} kishigacha, kechasi ${esc(formatSum(d.pricePerNight))} dan</li>`)
      .join('');
    const body =
      `<main><h1>${esc(page.guide.h1)}</h1><p>${esc(page.guide.lead)}</p>` +
      (list ? `<h2>E’lonlar</h2><ul>${list}</ul>` : '') +
      page.guide.highlights.map((h) => `<h3>${esc(h.title)}</h3><p>${esc(h.text)}</p>`).join('') +
      `<h2>Qachon borish kerak</h2><p>${esc(page.guide.season)}</p><h2>Yo‘l</h2><p>${esc(page.guide.road)}</p>` +
      `<h2>Ko‘p beriladigan savollar</h2>${page.faq.map((f) => `<h3>${esc(f.q)}</h3><p>${esc(f.a)}</p>`).join('')}</main>`;
    const image = absolute(origin, all.find((d) => d.region === id)?.photos[0] ?? '/icon-512.png');
    return renderPage(html, { ...regionMeta(page), url, image, jsonLd: regionJsonLd(page, all, origin) }, body);
  });

  app.get<{ Params: { id: string } }>('/dacha/:id', async (req, reply) => {
    const html = await indexHtml();
    reply.type('text/html; charset=utf-8').header('Cache-Control', 'no-cache');
    const row = ID.test(req.params.id)
      ? (await db.select().from(dachas).where(and(eq(dachas.id, req.params.id), sql`${dachas.status} = 'published'`)))[0]
      : undefined;
    if (!row) {
      // The app shows its own "not found"; search engines get a 404.
      reply.code(404);
      return renderPage(html, { title: 'Dacha topilmadi · Escape', description: 'Bu e’lon mavjud emas yoki yopilgan.', url: `${origin}/home` }, '', true);
    }
    const { phones: _, ...d } = toDacha(row);
    const pub = d.location ? { ...d, location: fuzzPoint(d.id, d.location) } : d;
    const others = (
      await db
        .select()
        .from(dachas)
        .where(and(eq(dachas.region, row.region), eq(dachas.status, 'published'), sql`${dachas.id} <> ${row.id}`))
        .limit(6)
    ).map(toDacha);
    return renderPage(html, dachaSeo(pub, origin), dachaBody(pub, origin, others));
  });
}


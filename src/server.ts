import { AngularNodeAppEngine, createNodeRequestHandler, isMainModule, writeResponseToNodeResponse } from '@angular/ssr/node';
import express from 'express';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { environment } from './environments/environment';
import path from 'path';
import fs from 'fs';
import { createProxyMiddleware } from 'http-proxy-middleware'; // option A
import * as https from 'https';
import * as http from 'http';
import { ALL_CITY_SLUGS } from './app/pages/trademark-city-page/city-data';
import { ALL_INDUSTRY_SLUGS } from './app/pages/trademark-industry-page/industry-data';
import { ALL_COMPARISON_SLUGS } from './app/pages/comparison-page/comparison-data';
import { guideSlugs } from './app/pages/guide-page/guide-sources';
import type { HomeRenderContext } from './app/home-v2/home-content';
import { homeArticlesEndpoint, homeFilingsEndpoint, readHomeArticles } from './server/home-content';

let staticUrls: string[] = [];

const serverDistFolder = dirname(fileURLToPath(import.meta.url));
const browserDistFolder = resolve(serverDistFolder, '../browser');
const __dirname = path.dirname(serverDistFolder);

const app = express();
// @angular/ssr >= 19.2.20 validates the request Host against an allowlist to prevent SSRF. When it
// does not match it does NOT error — it silently falls back to client-side rendering and returns
// 200 with the empty app shell, which is how every route on this site served 0 words to crawlers.
// nginx terminates TLS and proxies here, so the real host arrives via X-Forwarded-*; without
// trustProxyHeaders those are ignored and the check fails on the internal host too.
// Equivalent env vars (no rebuild needed) are NG_ALLOWED_HOSTS and NG_TRUST_PROXY_HEADERS.
// NOTE: once this list is non-empty a non-matching Host is a hard 400, not a CSR fallback — so
// localhost/127.0.0.1 stay listed to keep `node dist/.../server.mjs` runs and any health check
// that hits the port directly from breaking. nginx sends `proxy_set_header Host $host`, and
// www.trademarx.in is 301'd to the apex before it ever reaches this process.
const angularApp = new AngularNodeAppEngine({
  allowedHosts: ['trademarx.in', 'www.trademarx.in', 'localhost', '127.0.0.1'],
  trustProxyHeaders: true,
});
const SITE_URL = 'https://trademarx.in';
// Security headers
const devOrigins = environment.production ? '' : ' http://localhost:8080 http://localhost:8082 http://localhost:4200';
app.use((_req, res, next) => {
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    // data: permits the sandboxed email previews in the admin outreach screens.
    // frame-src takes all of *.razorpay.com: subscription checkout's mandate flows (UPI Autopay,
    // card mandate, e-NACH) can frame Razorpay hosts beyond api. and checkout., and a CSP refusal
    // shows up only as a blank payment window with a console error.
    'Content-Security-Policy',
    `default-src 'self'; script-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://kit.fontawesome.com https://www.google.com https://www.gstatic.com https://googleads.g.doubleclick.net https://admin.trademarx.in https://cms.trademarx.in https://checkout.razorpay.com https://cdn.razorpay.com ; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com https://ka-f.fontawesome.com data:; img-src 'self' data: https: blob:; connect-src 'self'${devOrigins} https://cms.trademarx.in https://admin.trademarx.in https://www.googletagmanager.com https://region1.google-analytics.com https://ka-f.fontawesome.com https://www.google-analytics.com https://analytics.google.com https://www.google.com https://www.googleadservices.com https://*.doubleclick.net https://api.razorpay.com https://checkout.razorpay.com https://lumberjack.razorpay.com ; frame-src data: https://www.google.com https://*.razorpay.com; object-src 'none'; base-uri 'self';`,
  );
  next();
});

// The agent frontend lives in its own deployment. Preserve old links on the main site.
app.use((req, res, next) => {
  if ((req.method === 'GET' || req.method === 'HEAD') &&
      /^\/(?:agent-home|agent-portal|agent-login|create-agent-account|forgot-password)(?:\/|$)/.test(req.path)) {
    return res.redirect(301, `https://agent.trademarx.in${req.originalUrl}`);
  }
  return next();
});

// Permanent redirect for previously indexed dead URL
app.get('/articles', (_req, res) => res.redirect(301, '/blogs'));

// /iso-9001/:city was the old URL shape for the ISO 9001 city landing pages, since renamed
// to /iso/:city (see STATIC_PAGES below). Google still has dozens of the old URLs indexed
// as soft 404s; redirecting preserves that link equity instead of sending crawlers to a 404.
app.get('/iso-9001/:city', (req, res) => res.redirect(301, `/iso/${req.params['city']}`));

app.get(homeArticlesEndpoint.path, homeArticlesEndpoint.handler);
app.get(homeFilingsEndpoint.path, homeFilingsEndpoint.handler);

export function walk(dir: string, urlPath = '') {
  const files = fs.readdirSync(dir);

  for (const file of files) {
    const fullPath = path.join(dir, file);
    const stat = fs.statSync(fullPath);

    if (stat.isDirectory()) {
      walk(fullPath, `${urlPath}/${file}`);
    }

    if (file === 'index.html' && urlPath !== '') {
      staticUrls.push(`${SITE_URL}${urlPath}`);
    }
  }
}

/**
 * Example Express Rest API endpoints can be defined here.
 * Uncomment and define endpoints as necessary.
 *
 * Example:
 * ```ts
 * app.get('/api/**', (req, res) => {
 *   // Handle API request
 * });
 * ```
 */

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

const TODAY = '2026-06-08';

const CORE_PAGES = [
  { loc: `${SITE_URL}/`, lastmod: TODAY },
  { loc: `${SITE_URL}/trademark`, lastmod: TODAY },
  { loc: `${SITE_URL}/trademark-classes`, lastmod: TODAY },
  { loc: `${SITE_URL}/msme-registration`, lastmod: TODAY },
  { loc: `${SITE_URL}/iec-registration`, lastmod: TODAY },
  { loc: `${SITE_URL}/iso`, lastmod: TODAY },
  { loc: `${SITE_URL}/iso/iso-9001-2015`, lastmod: TODAY },
  { loc: `${SITE_URL}/search`, lastmod: TODAY },
  { loc: `${SITE_URL}/trademark-certificate-download`, lastmod: TODAY },
  { loc: `${SITE_URL}/about-us`, lastmod: TODAY },
  { loc: `${SITE_URL}/blogs`, lastmod: TODAY },
  { loc: `${SITE_URL}/contact`, lastmod: TODAY },
  { loc: `${SITE_URL}/privacy-policy`, lastmod: TODAY },
  { loc: `${SITE_URL}/terms-and-conditions`, lastmod: TODAY },
  { loc: `${SITE_URL}/trademark-filing-trends`, lastmod: TODAY },
  // The developer/API page sits outside the public layout (its own minimal header, no site
  // footer), so it picks up no internal links from the rest of the site the way every other
  // page does. Without an entry here it was reachable only by typing the URL — orphaned from
  // both the crawl graph and the sitemap.
  { loc: `${SITE_URL}/developers`, lastmod: TODAY },
];

const STATIC_PAGES = [
  ...CORE_PAGES,
  ...ALL_CITY_SLUGS.map(s => ({ loc: `${SITE_URL}/trademark/${s}`, lastmod: TODAY })),
  ...ALL_CITY_SLUGS.map(s => ({ loc: `${SITE_URL}/msme-registration/${s}`, lastmod: TODAY })),
  ...ALL_CITY_SLUGS.map(s => ({ loc: `${SITE_URL}/iec-registration/${s}`, lastmod: TODAY })),
  ...ALL_CITY_SLUGS.map(s => ({ loc: `${SITE_URL}/iso/${s}`, lastmod: TODAY })),
  ...ALL_INDUSTRY_SLUGS.map(s => ({ loc: `${SITE_URL}/trademark/industry/${s}`, lastmod: TODAY })),
  { loc: `${SITE_URL}/compare`, lastmod: TODAY },
  ...ALL_COMPARISON_SLUGS.map(s => ({ loc: `${SITE_URL}/compare/${s}`, lastmod: TODAY })),
  { loc: `${SITE_URL}/trademark-status`, lastmod: TODAY },
  ...guideSlugs('status').map(s => ({ loc: `${SITE_URL}/trademark-status/${s}`, lastmod: TODAY })),
  { loc: `${SITE_URL}/how-to-trademark`, lastmod: TODAY },
  ...guideSlugs('usecase').map(s => ({ loc: `${SITE_URL}/how-to-trademark/${s}`, lastmod: TODAY })),
];

interface RawBlogEntry {
  slug: string;
  updatedAt: string;
}
interface TrademarkSitemapEntry {
  slug: string;
  lastmod: string;
}

app.get('/sitemap.xml', async (req, res) => {
  try {
    const [blogResponse, tmResponse, trendsResponse] = await Promise.all([
      fetch(`https://cms.trademarx.in/api/blogs?fields[0]=slug&fields[1]=updatedAt`),
      fetch(`https://admin.trademarx.in/api/trademarks/sitemap?page=0&size=5000`),
      // Relative paths for every dimensional / periodic trends page (state, class, month, journal).
      fetch(`https://admin.trademarx.in/api/trademarks/trends/sitemap`).catch(() => null),
    ]);

    const blogJson: { data: RawBlogEntry[] } = await blogResponse.json();
    const tmEntries: TrademarkSitemapEntry[] = await tmResponse.json();
    const trendsPaths: string[] = trendsResponse && trendsResponse.ok ? await trendsResponse.json() : [];

    const blogUrls = blogJson.data.map(
      blog => `
    <url>
      <loc>${SITE_URL}/blogs/${blog.slug}</loc>
      <lastmod>${new Date(blog.updatedAt).toISOString().split('T')[0]}</lastmod>
    </url>`,
    );

    const trademarkUrls = tmEntries.map(
      e => `
    <url>
      <loc>${SITE_URL}/trademarks/${e.slug}</loc>
      <lastmod>${e.lastmod}</lastmod>
    </url>`,
    );

    const staticUrlEntries = STATIC_PAGES.map(
      p => `
    <url>
      <loc>${p.loc}</loc>
      <lastmod>${p.lastmod}</lastmod>
    </url>`,
    );

    // Trends pages are live SSR queries recomputed on every render, so their lastmod is
    // genuinely today — unlike the hand-maintained TODAY constant used for static pages,
    // which had gone stale and was making every trends URL claim an old change date.
    const trendsLastmod = new Date().toISOString().slice(0, 10);
    const trendsUrls = trendsPaths.map(
      path => `
    <url>
      <loc>${SITE_URL}${path}</loc>
      <lastmod>${trendsLastmod}</lastmod>
    </url>`,
    );

    const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${staticUrlEntries.join('')}
${trendsUrls.join('')}
${blogUrls.join('')}
${trademarkUrls.join('')}
</urlset>`;

    res.header('Content-Type', 'application/xml');
    res.send(sitemap);
  } catch (err) {
    console.error('❌ Sitemap error:', err);
    res.status(500).send('Sitemap error');
  }
});
// ─────────────────────────────────────────────────────────────────────────────
// Proprietor portfolio pages (/trademarks-by/:slug).
//
// These live in their own sitemap index rather than in /sitemap.xml: there is one URL per
// distinct applicant with 2+ public filings, which is far past the 50,000-URL cap a single
// urlset is allowed. The backend holds the qualifying slug list (cached, recomputed hourly)
// and hands out one shard per request.
// ─────────────────────────────────────────────────────────────────────────────

const COMPANY_SITEMAP_SHARD_SIZE = 45000;
const ADMIN_API = 'https://admin.trademarx.in/api/trademarks';

interface ProprietorSitemapShard {
  entries: Array<{ slug: string; applicationNo: number }>;
  total: number;
  page: number;
  size: number;
  totalPages: number;
}

async function fetchProprietorShard(page: number): Promise<ProprietorSitemapShard> {
  const res = await fetch(`${ADMIN_API}/proprietors/sitemap?page=${page}&size=${COMPANY_SITEMAP_SHARD_SIZE}`);
  if (!res.ok) {
    throw new Error(`proprietor sitemap shard ${page} responded ${res.status}`);
  }
  return (await res.json()) as ProprietorSitemapShard;
}

/** Sitemap index listing the company shards. Referenced from robots.txt. */
app.get('/sitemap-companies.xml', async (_req, res) => {
  try {
    // Shard 0 doubles as the "how many shards are there" probe, so the index costs one call.
    const first = await fetchProprietorShard(0);
    const lastmod = new Date().toISOString().slice(0, 10);
    const shards = Array.from(
      { length: Math.max(1, first.totalPages) },
      (_unused, i) => `
  <sitemap>
    <loc>${SITE_URL}/sitemap-companies-${i}.xml</loc>
    <lastmod>${lastmod}</lastmod>
  </sitemap>`,
    );

    res.header('Content-Type', 'application/xml');
    res.send(`<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${shards.join('')}
</sitemapindex>`);
  } catch (err) {
    console.error('❌ Company sitemap index error:', err);
    res.status(500).send('Sitemap error');
  }
});

app.get('/sitemap-companies-:shard.xml', async (req, res) => {
  const shard = Number(req.params['shard']);
  if (!Number.isInteger(shard) || shard < 0) {
    res.status(404).send('Not found');
    return;
  }

  try {
    const { entries } = await fetchProprietorShard(shard);
    if (!entries.length) {
      res.status(404).send('Not found');
      return;
    }

    const lastmod = new Date().toISOString().slice(0, 10);
    const urls = entries.map(
      entry => `
  <url>
    <loc>${SITE_URL}/trademarks-by/${encodeURIComponent(entry.slug)}/${entry.applicationNo}</loc>
    <lastmod>${lastmod}</lastmod>
  </url>`,
    );

    res.header('Content-Type', 'application/xml');
    res.send(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('')}
</urlset>`);
  } catch (err) {
    console.error(`❌ Company sitemap shard ${shard} error:`, err);
    res.status(500).send('Sitemap error');
  }
});

/**
 * Stable public URL for the OpenAPI definition of the free trademark-data API.
 *
 * The document itself is generated by springdoc and lives at
 * admin.trademarx.in/v3/api-docs/public-api, but that is an implementation detail: it moves if the
 * springdoc group is renamed or the admin host changes. API directories key their record on the URL
 * you hand them and mostly give you no way to update it later, so submissions must point here.
 *
 * Cached in-process, and the last good copy is kept forever as a fallback: a directory that polls
 * during a tmadmin restart would otherwise record this URL as dead.
 */
const OPENAPI_UPSTREAM = 'https://admin.trademarx.in/v3/api-docs/public-api';
const OPENAPI_TTL_MS = 60 * 60 * 1000;
let openApiCache: { body: string; fetchedAt: number } | null = null;

app.get('/openapi.json', async (_req, res) => {
  res.type('application/json');
  // Browser-based tooling (Swagger Editor, ReDoc demos, directory validators) fetches this
  // cross-origin; without CORS they fail with an opaque network error.
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'public, max-age=3600');

  if (openApiCache && Date.now() - openApiCache.fetchedAt < OPENAPI_TTL_MS) {
    res.send(openApiCache.body);
    return;
  }

  try {
    const upstream = await fetch(OPENAPI_UPSTREAM);
    if (!upstream.ok) {
      throw new Error(`upstream responded ${upstream.status}`);
    }
    const body = await upstream.text();
    // Parse before caching: springdoc answers 200 with an HTML error page in some failure modes,
    // and serving that as application/json is what breaks a directory's importer.
    JSON.parse(body);
    openApiCache = { body, fetchedAt: Date.now() };
    res.send(body);
  } catch (err) {
    console.error('❌ /openapi.json upstream error:', err);
    if (openApiCache) {
      res.send(openApiCache.body);
      return;
    }
    res.status(503).json({ error: 'OpenAPI definition temporarily unavailable' });
  }
});

app.get('/robots.txt', (req, res) => {
  res.type('text/plain');
  res.send(`
User-agent: *
Allow: /

User-agent: ShapBot
Allow: /
Crawl-delay: 5

Sitemap: https://trademarx.in/sitemap.xml
Sitemap: https://trademarx.in/sitemap-companies.xml
`);
});
/**
 * Hostnames /og-image-proxy will fetch from.
 *
 * Derived by parsing the configured URLs rather than comparing against them as strings: the config
 * holds "https://cms.trademarx.in" while a request carries a hostname, and matching one against the
 * other by substring is how the original check ended up accepting everything.
 */
const OG_PROXY_ALLOWED_HOSTS = [environment.BaseBlogUrl]
  .filter(Boolean)
  .map(value => {
    try {
      return new URL(value).hostname.toLowerCase();
    } catch {
      return value.toLowerCase();
    }
  });

/**
 * Fetches an image from the CMS so social scrapers see it on our own origin.
 *
 * This endpoint makes a server-side request to a URL supplied by the caller, so the host allowlist
 * is the only thing standing between it and every service reachable from this box - the Spring API
 * on :8080, the other tenants' apps, and any cloud metadata endpoint. It previously enforced
 * nothing at all: the check read `allowedHosts.some(host => host.includes(host))`, where the arrow
 * parameter shadowed the outer one, so it asked whether each string contained itself and was always
 * true. It then failed to `return` after sending 403, so even a working check would have gone on to
 * fetch the URL anyway.
 *
 * Redirects are deliberately not followed - Node's http.get does not follow them - so an allowed
 * host cannot bounce the request onto an internal one.
 */
app.get('/og-image-proxy', (req, res) => {
  const imageUrl = req.query['src'] as string;
  if (!imageUrl) {
    res.status(400).send('Missing src parameter');
    return;
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(imageUrl);
  } catch {
    res.status(400).send('Invalid URL');
    return;
  }

  // Anything but http(s) - file:, gopher:, data: - is not an image fetch and has no business here.
  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    res.status(400).send('Unsupported protocol');
    return;
  }

  // Exact hostname match. A suffix or substring test would accept
  // "cms.trademarx.in.attacker.example" and "evil-cms.trademarx.in" alike.
  if (!OG_PROXY_ALLOWED_HOSTS.includes(parsedUrl.hostname.toLowerCase())) {
    res.status(403).send('Forbidden host');
    return;
  }

  const protocol = parsedUrl.protocol === 'https:' ? https : http;

  protocol
    // The parsed URL, not the raw string, so what is fetched is exactly what was validated.
    .get(parsedUrl, imageRes => {
      // Forward content-type and cache headers
      res.setHeader('Content-Type', imageRes.headers['content-type'] || 'image/jpeg');
      res.setHeader('Cache-Control', 'public, max-age=86400'); // cache 1 day
      res.setHeader('Access-Control-Allow-Origin', '*');
      imageRes.pipe(res);
    })
    .on('error', () => {
      res.status(500).send('Failed to fetch image');
    });
});

// These public pages include data from the CMS and trademark API. Keep their rendered HTML in
// process so each visitor does not have to wait for those services. Five minutes is shorter than
// the displayed stats update interval; a stale copy can cover a slow or failed refresh for an hour.
const PAGE_FRESH_MS = 5 * 60 * 1000;
const PAGE_STALE_MS = PAGE_FRESH_MS + 60 * 60 * 1000;
type RenderedPage = { html: string; renderedAt: number; cacheable: boolean };
type SsrContext = HomeRenderContext & { statusCode?: number; host: string };
const pageHtmlCache = new Map<string, RenderedPage>();
const pageRefreshes = new Map<string, Promise<RenderedPage>>();
const pageRefreshRetryAt = new Map<string, number>();

function isHomepage(req: express.Request) {
  return /^\/(?:home\/?)?$/i.test(req.originalUrl.split('?')[0]);
}

function createSsrContext(req: express.Request): SsrContext {
  return {
    host: (req.headers['x-forwarded-host'] as string) || req.headers.host || '',
    homeArticles: isHomepage(req) ? readHomeArticles() : undefined,
  };
}

function setPageTiming(res: express.Response, cache: 'HIT' | 'STALE' | 'MISS' | 'BYPASS', renderStartedAt?: number) {
  const render = renderStartedAt === undefined ? '' : `, ssr;dur=${Math.round(performance.now() - renderStartedAt)}`;
  res.append('Server-Timing', `pageCache;desc="${cache}"${render}`);
}

function cacheablePage(req: express.Request): string | null {
  // Public, anonymous pages only. This middleware is mounted at `/**`, which strips the matched
  // path from req.path; originalUrl is therefore the source of truth for the route cache key.
  // These pages never render account data: authentication is browser-storage based, and requests
  // carrying Authorization continue through the uncached SSR path.
  const host = (req.headers['x-forwarded-host'] as string | undefined) || req.headers.host || '';
  if (req.method !== 'GET' || host !== 'trademarx.in' || req.headers.authorization || req.originalUrl.includes('?')) {
    return null;
  }
  const requestedPath = new URL(req.originalUrl, 'http://localhost').pathname;
  const isPublicTrendsPage =
    requestedPath === '/trademark-filing-trends' ||
    /^\/trademark-filings\/[a-z0-9-]+$/.test(requestedPath) ||
    /^\/trademark-trends\/class\/(?:[1-9]|[1-3][0-9]|4[0-5])$/.test(requestedPath) ||
    /^\/trademark-trends\/\d{4}-(?:0[1-9]|1[0-2])$/.test(requestedPath) ||
    /^\/trademark-journal\/\d+$/.test(requestedPath);
  return requestedPath === '/' || isPublicTrendsPage ? requestedPath : null;
}

function renderPublicPage(req: express.Request, key: string): Promise<RenderedPage> {
  const existing = pageRefreshes.get(key);
  if (existing) return existing;

  const refresh = (async () => {
    const context = createSsrContext(req);
    // Angular creates its web Request synchronously, before a stale page is sent to the visitor.
    const response = await angularApp.handle(req, context);
    if (!response || response.status !== 200 || context.statusCode && context.statusCode !== 200 || response.headers.has('set-cookie')) {
      throw new Error(`Cannot cache SSR response for ${key}: ${response?.status ?? 'empty'}`);
    }
    // Let the next visit render the article links once the first background fetch completes.
    const cacheable = key !== '/' || context.homeArticles !== undefined;
    const page = { html: await response.text(), renderedAt: Date.now(), cacheable };
    if (cacheable) pageHtmlCache.set(key, page);
    pageRefreshRetryAt.delete(key);
    return page;
  })()
    .catch(err => {
      // An unavailable upstream must not trigger a new render on every visitor request.
      pageRefreshRetryAt.set(key, Date.now() + 60 * 1000);
      throw err;
    })
    .finally(() => pageRefreshes.delete(key));

  pageRefreshes.set(key, refresh);
  return refresh;
}

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use('/**', (req, res, next) => {
  const cacheKey = cacheablePage(req);
  if (cacheKey) {
    const cached = pageHtmlCache.get(cacheKey);
    const age = cached ? Date.now() - cached.renderedAt : Infinity;
    // The cache only admits anonymous public pages, so an edge cache may keep a short fresh copy
    // and serve the last good render during an upstream refresh. This is essential for trends:
    // a cache miss can otherwise make every visitor wait on a large aggregation.
    const sendPage = (page: RenderedPage) => {
      res.setHeader('Cache-Control', page.cacheable
        ? 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600'
        : 'no-store');
      res.type('html').send(page.html);
    };
    if (cached && age < PAGE_FRESH_MS) {
      setPageTiming(res, 'HIT');
      sendPage(cached);
      return;
    }
    if (cached && age < PAGE_STALE_MS) {
      if (Date.now() >= (pageRefreshRetryAt.get(cacheKey) ?? 0)) {
        void renderPublicPage(req, cacheKey).catch(err => console.error(`SSR refresh failed for ${cacheKey}:`, err));
      }
      setPageTiming(res, 'STALE');
      sendPage(cached);
      return;
    }
    const startedAt = performance.now();
    void renderPublicPage(req, cacheKey)
      .then(page => {
        setPageTiming(res, 'MISS', startedAt);
        sendPage(page);
      })
      .catch(next);
    return;
  }

  // Mutable context the app can write to during render (Angular exposes it via
  // REQUEST_CONTEXT; see SsrStatusService). Without it every route — including
  // /not-found — answered 200, so dead URLs read as soft 404s to crawlers.
  // Host is carried through the same context so the app can tell which site it is rendering
  // for. The agent portal is served on its own subdomain, and a route guard that only reads
  // window.location would let the server render agent pages for the main site before the
  // browser ever corrects it.
  const startedAt = performance.now();
  const ssrContext = createSsrContext(req);

  angularApp
    .handle(req, ssrContext)
    .then(response => {
      if (!response) {
        next();
        return undefined;
      }
      const status = ssrContext.statusCode;
      // Response.status is read-only, so re-wrap when the app asked for a different code.
      const finalResponse =
        status && status !== response.status ? new Response(response.body, { status, headers: response.headers }) : response;
      setPageTiming(res, 'BYPASS', startedAt);
      return writeResponseToNodeResponse(finalResponse, res);
    })
    .catch(next);
});

/**
 * Start the server if this module is the main entry point.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url)) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, () => {
    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);

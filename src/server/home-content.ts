import type { RequestHandler } from 'express';
import { environment } from '../environments/environment';
import { HOME_ARTICLES_PATH, HOME_FILINGS_PATH, type HomeArticle } from '../app/home-v2/home-content';
import type { BlogData } from '../models/blog.model';
import type { IFirmFiling } from '../models/firm-filing.model';

const FRESH_MS = 5 * 60 * 1000;
const RETRY_MS = 60 * 1000;
const UPSTREAM_TIMEOUT_MS = 5000;

function cachedContent<T>(name: string, url: URL, parse: (body: unknown) => T) {
  let snapshot: { content: T; updatedAt: number; upstreamMs: number } | undefined;
  let pending: Promise<void> | undefined;
  let retryAt = 0;

  function refresh() {
    if (pending || Date.now() < retryAt || isFresh()) return pending;

    const startedAt = performance.now();
    pending = (async () => {
      const response = await fetch(url, {
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        redirect: 'error',
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const content = parse(await response.json());
      const upstreamMs = Math.round(performance.now() - startedAt);
      snapshot = { content, updatedAt: Date.now(), upstreamMs };
      console.info('[homepage-content]', { name, upstreamMs, status: 'ok' });
    })().catch(error => {
      retryAt = Date.now() + RETRY_MS;
      console.warn('[homepage-content]', {
        name,
        upstreamMs: Math.round(performance.now() - startedAt),
        status: 'error',
        reason: error instanceof Error ? error.message : 'Upstream request failed',
      });
    }).finally(() => {
      pending = undefined;
    });
    return pending;
  }

  function isFresh() {
    return !!snapshot && Date.now() - snapshot.updatedAt < FRESH_MS;
  }

  return {
    read() {
      void refresh();
      return snapshot?.content;
    },
    serve: (async (_req, res) => {
      const cache = snapshot ? (isFresh() ? 'HIT' : 'STALE') : 'MISS';
      const update = refresh();
      if (!snapshot) await update;
      res.setHeader('Server-Timing', [
        `contentCache;desc="${cache}"`,
        ...(cache === 'MISS' && update && snapshot ? [`${name};dur=${snapshot.upstreamMs}`] : []),
      ].join(', '));
      if (!snapshot) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(503).json({ error: 'Homepage content temporarily unavailable' });
        return;
      }
      res.setHeader('Cache-Control', isFresh() ? 'public, max-age=60' : 'no-cache');
      res.json(snapshot.content);
    }) satisfies RequestHandler,
  };
}

const articlesUrl = new URL('/api/blogs', environment.BaseBlogUrl);
articlesUrl.search = 'sort=createdAt:desc&pagination[limit]=3&fields[0]=title&fields[1]=excerpt&fields[2]=slug&populate[featuredImage]=true';

const articles = cachedContent('articlesUpstream', articlesUrl, (body): HomeArticle[] => {
  const data = (body as { data?: Partial<BlogData>[] } | null)?.data;
  if (!Array.isArray(data)) throw new Error('Expected an article list');
  return data.slice(0, 3).map(article => {
    if (typeof article?.title !== 'string' || typeof article.slug !== 'string' || !article.slug) {
      throw new Error('Invalid article');
    }
    return {
      title: article.title,
      slug: article.slug,
      excerpt: article.excerpt ?? '',
      imagePath: article.featuredImage?.formats?.small?.url ?? article.featuredImage?.url,
    };
  });
});

const filingsUrl = new URL('api/trademarks/firm-recent-filings?limit=20', environment.BaseApiUrl);
const filings = cachedContent('filingsUpstream', filingsUrl, (body): IFirmFiling[] => {
  if (!Array.isArray(body)) throw new Error('Expected a filings list');
  return (body as IFirmFiling[]).slice(0, 20).map(({ name, applicationNo, tmClass, imgUrl, url }) =>
    ({ name, applicationNo, tmClass, imgUrl, url }));
});

export const readHomeArticles = articles.read;
export const homeArticlesEndpoint = { path: HOME_ARTICLES_PATH, handler: articles.serve };
export const homeFilingsEndpoint = { path: HOME_FILINGS_PATH, handler: filings.serve };

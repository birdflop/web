import { type RequestHandler } from '@qwik.dev/router';
import { createSitemap, type SitemapEntry } from './create-sitemap';
import { serverListEntries, sitemapRoutes } from './routes';
import { getMarkdownItems } from '~/routes/docs/layout';
import { getDB, repoPlugins, servers } from '~/util/db';
import { docsDate } from '~/util/seo';

// Every page file under src/routes, read at build time. Only the keys are
// used; the lazy imports are never called.
const routeFiles = Object.keys(
  import.meta.glob('/src/routes/**/index*.{tsx,md,mdx}')
);

export const onGet: RequestHandler = async (ev) => {
  let listings: Parameters<typeof serverListEntries>[0] = [];
  try {
    listings = await getDB()
      .select({
        slug: servers.slug,
        edition: servers.edition,
        tags: servers.tags,
        updatedAt: servers.updatedAt,
      })
      .from(servers)
      .all();
  } catch (err) {
    // The static pages are still worth serving if D1 is unavailable.
    console.error('Sitemap: failed to load server listings:', err);
  }

  let plugins: SitemapEntry[] = [];
  try {
    const rows = await getDB()
      .select({ slug: repoPlugins.slug, updatedAt: repoPlugins.updatedAt })
      .from(repoPlugins)
      .all();
    plugins = rows.map(({ slug, updatedAt }) => ({
      loc: `/plugins/${slug}/`,
      priority: 0.5,
      lastmod: updatedAt,
    }));
  } catch (err) {
    console.error('Sitemap: failed to load plugins:', err);
  }

  const docs = await getMarkdownItems();

  // A Response keeps its own Content-Type; send(200, string) served text/html.
  throw ev.send(
    new Response(
      createSitemap([
        ...sitemapRoutes(routeFiles, (route) =>
          docsDate(docs[route]?.last_updated)
        ),
        ...serverListEntries(listings),
        ...plugins,
      ]),
      {
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          // Listings change often enough for an hour of staleness to be fine.
          'Cache-Control': 'public, max-age=3600',
        },
      }
    )
  );
};

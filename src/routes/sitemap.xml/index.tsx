import { type RequestHandler } from '@qwik.dev/router';
import { createSitemap } from './create-sitemap';
import { sitemapRoutes } from './routes';

// Every page file under src/routes, read at build time. Only the keys are
// used; the lazy imports are never called.
const routeFiles = Object.keys(
  import.meta.glob('/src/routes/**/index*.{tsx,md,mdx}')
);

export const onGet: RequestHandler = (ev) => {
  // A Response keeps its own Content-Type; send(200, string) served text/html.
  throw ev.send(
    new Response(createSitemap(sitemapRoutes(routeFiles)), {
      headers: { 'Content-Type': 'application/xml; charset=utf-8' },
    })
  );
};

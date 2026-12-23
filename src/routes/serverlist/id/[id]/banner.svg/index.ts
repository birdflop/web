import type { RequestHandler } from '@qwik.dev/router';
import { getDB } from '~/util/db';
import {
  getBannerData,
  isBannerTheme,
  parseServerId,
  renderBanner,
} from '~/util/serverlist/banner';
import { SITE_ORIGIN } from '~/util/seo';

const MAX_AGE_S = 5 * 60;

// Live banner image that owners embed on their own sites. One popular site can
// load it a lot, so each colo renders a given banner once per MAX_AGE_S.
export const onGet: RequestHandler = async ({ params, query, send, error }) => {
  const id = parseServerId(params.id);
  if (id === null) throw error(404, 'Server not found');
  const themeParam = query.get('theme');
  const theme = isBannerTheme(themeParam) ? themeParam : 'dark';

  // Workers only; there is no edge cache in local dev. Keyed on the parsed
  // values so extra query parameters can't get around it.
  const cache =
    typeof caches === 'undefined'
      ? null
      : (caches as unknown as { default?: Cache }).default;
  const cacheKey = `${SITE_ORIGIN}/serverlist/id/${id}/banner.svg?theme=${theme}`;
  const cached = await cache?.match(cacheKey);
  // Copied because a cached response's headers are read-only.
  if (cached) throw send(new Response(cached.body, cached));

  const data = await getBannerData(getDB(), id);
  if (!data) throw error(404, 'Server not found');

  const response = new Response(renderBanner(data, theme), {
    headers: {
      'Content-Type': 'image/svg+xml; charset=utf-8',
      'Cache-Control': `public, max-age=${MAX_AGE_S}`,
      // The banner holds owner-written text. It is escaped, and this keeps
      // anything from running if the file is opened on its own.
      'Content-Security-Policy':
        "default-src 'none'; img-src data:; style-src 'unsafe-inline'",
      'X-Content-Type-Options': 'nosniff',
      'Cross-Origin-Resource-Policy': 'cross-origin',
    },
  });
  await cache?.put(cacheKey, response.clone());
  throw send(response);
};

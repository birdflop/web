import type { RequestHandler } from '@qwik.dev/router';
import { SITE_ORIGIN } from '~/util/seo';
import { parseServerId } from '~/util/serverlist/banner';
import { uploadObject, uploadsBucket } from '~/util/serverlist/uploads';

// A file never changes under its name. This is short of forever so that one an
// owner or admin took down is gone from caches within a day.
const MAX_AGE_S = 24 * 60 * 60;

/** Serves uploaded banners from storage. */
export const onGet: RequestHandler = async (event) => {
  const { params, send, error } = event;
  const id = parseServerId(params.id);
  const upload = id === null ? null : uploadObject(id, params.file);
  if (!upload) throw error(404, 'Image not found');

  // Workers only; there is no edge cache in local dev.
  const cache =
    typeof caches === 'undefined'
      ? null
      : (caches as unknown as { default?: Cache }).default;
  const cacheKey = `${SITE_ORIGIN}/serverlist/id/${id}/uploads/${params.file}`;
  const cached = await cache?.match(cacheKey);
  // Copied because a cached response's headers are read-only.
  if (cached) throw send(new Response(cached.body, cached));

  const object = await uploadsBucket(event)?.get(upload.key);
  if (!object) throw error(404, 'Image not found');

  const response = new Response(object.body, {
    headers: {
      'Content-Type': upload.type,
      'Cache-Control': `public, max-age=${MAX_AGE_S}`,
      // Uploads are checked to be images; this keeps them from being treated
      // as anything else.
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'",
      'Cross-Origin-Resource-Policy': 'cross-origin',
    },
  });
  await cache?.put(cacheKey, response.clone());
  throw send(response);
};

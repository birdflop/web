import type { RequestHandler } from '@qwik.dev/router';
import { checkAdmin } from '~/routes/layout';
import { isZip, jarKey } from '~/util/pluginRepo/storage';
import { LIMITS } from '~/util/pluginRepo/types';
import { uploadsBucket } from '~/util/serverlist/uploads';

/**
 * Stores a jar and answers with its file ID, which publishing then refers to.
 * Jars are too big to send along with the rest of the form.
 */
export const onPost: RequestHandler = async (event) => {
  const { request, url, json } = event;
  if (!checkAdmin(event) || request.headers.get('origin') !== url.origin)
    throw json(401, { error: 'Only admins can upload plugins.' });

  const tooBig = `Jars can be up to ${LIMITS.jarBytes / 1024 / 1024} MB.`;
  if (Number(request.headers.get('content-length')) > LIMITS.jarBytes)
    throw json(413, { error: tooBig });
  const sha512 = request.headers.get('x-sha512') ?? '';
  if (!/^[0-9a-f]{128}$/.test(sha512))
    throw json(400, { error: 'The upload is missing its hash.' });
  const bucket = uploadsBucket(event);
  if (!bucket) throw json(503, { error: 'Uploads are unavailable right now.' });

  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > LIMITS.jarBytes) throw json(413, { error: tooBig });
  if (!isZip(bytes)) throw json(400, { error: "That file isn't a jar." });

  const fileId = crypto.randomUUID();
  try {
    // Storage refuses the file if it doesn't match the hash.
    await bucket.put(jarKey(fileId)!, bytes, {
      sha512,
      httpMetadata: { contentType: 'application/java-archive' },
    });
  } catch (err) {
    console.error('Error uploading jar:', err);
    throw json(500, { error: 'The jar could not be saved. Please try again.' });
  }
  throw json(200, { fileId });
};

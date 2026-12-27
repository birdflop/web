import type { RequestHandler } from '@qwik.dev/router';
import { eq } from 'drizzle-orm';
import { getDB, servers } from '~/util/db';
import { parseServerId } from '~/util/serverlist/banner';

// Permanent link to a listing. Its slug follows its name, so links that owners
// post elsewhere (the banner embed) go through the id instead.
export const onGet: RequestHandler = async ({
  params,
  redirect,
  error,
  cacheControl,
}) => {
  const id = parseServerId(params.id);
  const server =
    id !== null &&
    (await getDB()
      .select({ slug: servers.slug })
      .from(servers)
      .where(eq(servers.id, id))
      .get());
  if (!server) throw error(404, 'Server not found');
  // The target can change, so browsers must not remember it.
  cacheControl({ noStore: true });
  throw redirect(302, `/serverlist/${server.slug}/`);
};

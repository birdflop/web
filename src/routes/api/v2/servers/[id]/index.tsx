import type { RequestHandler } from '@qwik.dev/router';
import { eq } from 'drizzle-orm';
import { getDB, servers } from '~/util/db';
import { toApiServer } from '~/util/serverlist/api';
import { getMonthlyRank, parseServerId } from '~/util/serverlist/banner';
import { getListedServer } from '~/util/serverlist/queries';

export const onGet: RequestHandler = async ({ json, headers, params }) => {
  headers.set('Access-Control-Allow-Origin', '*');
  const id = parseServerId(params.id);
  const db = getDB();
  const listed =
    id === null ? null : await getListedServer(db, eq(servers.id, id));
  if (!listed) throw json(404, { error: 'Server not found' });

  const { rank } = await getMonthlyRank(db, listed.server.id);
  const server = toApiServer(listed.server, listed.status);
  headers.set('Cache-Control', 'public, max-age=60');
  throw json(200, {
    ...server,
    votes: { ...server.votes, rank },
    // A data URL of up to a few KB, so only here and not in the list.
    icon: listed.status?.icon ?? null,
  });
};

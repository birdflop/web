import type { RequestHandler } from '@qwik.dev/router';
import { getDB } from '~/util/db';
import { toApiServer } from '~/util/serverlist/api';
import {
  LIMITS,
  SERVER_ACCESS,
  SERVER_LANGUAGES,
  SERVER_REGIONS,
  SERVER_SORTS,
  SERVER_TAGS,
} from '~/util/serverlist/constants';
import { parseServerListParams, queryServers } from '~/util/serverlist/queries';

export const onGet: RequestHandler = async ({ json, headers, url }) => {
  const params = parseServerListParams(url.searchParams);
  const { rows, statuses, total, online, page } = await queryServers(
    getDB(),
    params
  );
  // Anyone may read this from their own site.
  headers.set('Access-Control-Allow-Origin', '*');
  headers.set('Cache-Control', 'public, max-age=60');
  throw json(200, {
    page,
    perPage: params.perPage,
    total,
    online,
    servers: rows.map((server) =>
      toApiServer(server, statuses[server.id] ?? null)
    ),
  });
};

const oneOf = (values: readonly string[]) =>
  values.map((value) => `"${value}"`).join(' | ');

/** The same filters as the server list page; unknown values are ignored. */
export const serverListOptions = {
  page: { type: 'number', description: 'The page to return.', default: 1 },
  perPage: {
    type: 'number',
    description: 'Servers per page, up to 100.',
    default: 20,
  },
  sort: {
    type: oneOf(SERVER_SORTS),
    description: '"votes" ranks by votes this month.',
    default: 'votes',
  },
  search: {
    type: 'string',
    description: 'Text in the name, description, tags or address.',
  },
  edition: { type: oneOf(['java', 'bedrock']), description: 'The edition.' },
  tag: { type: oneOf(SERVER_TAGS), description: 'The gamemode.' },
  version: {
    type: 'string',
    description: `A Minecraft version the server supports, up to ${LIMITS.version} characters.`,
  },
  region: {
    type: oneOf(Object.keys(SERVER_REGIONS)),
    description: 'Where the server is hosted.',
  },
  language: {
    type: oneOf(Object.keys(SERVER_LANGUAGES)),
    description: 'A language spoken in chat.',
  },
  access: {
    type: oneOf(Object.keys(SERVER_ACCESS)),
    description: 'Servers that allow cracked accounts, or are whitelisted.',
  },
  online: {
    type: 'boolean',
    description: 'Only servers that are online.',
    default: false,
  },
  verified: {
    type: 'boolean',
    description: 'Only servers hosted on Birdflop.',
    default: false,
  },
};

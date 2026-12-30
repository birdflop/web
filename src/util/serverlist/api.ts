// The public API's view of a listing. Fields are picked one by one, so a new
// column never becomes public by accident. Who voted is left out on purpose:
// the site doesn't show it either.

import { SITE_ORIGIN, absoluteUrl } from '~/util/seo';
import { stripBBCode } from './bbcode';
import type { PublicServerWithVotes } from './queries';
import type { ServerStatus } from './status';

/** A listing's banner as a full URL; uploads are stored as a path. */
export function bannerSrc(bannerUrl: string | null): string | null {
  return bannerUrl && new URL(bannerUrl, SITE_ORIGIN).href;
}

export function toApiServer(
  server: PublicServerWithVotes,
  status: ServerStatus | null
) {
  const address = (host: string | null, port: number | null) =>
    host ? { host, port } : null;
  return {
    id: server.id,
    name: server.name,
    slug: server.slug,
    // By id: the slug changes when the listing is renamed.
    url: absoluteUrl(`/serverlist/id/${server.id}/`),
    shortDescription: server.shortDescription,
    description: stripBBCode(server.description),
    edition: server.edition,
    java: address(server.javaHost, server.javaPort),
    bedrock: address(server.bedrockHost, server.bedrockPort),
    minVersion: server.minVersion,
    maxVersion: server.maxVersion,
    website: server.website,
    discord: server.discord,
    banner: bannerSrc(server.bannerUrl),
    tags: server.tags,
    region: server.region,
    languages: server.languages,
    cracked: server.cracked,
    whitelisted: server.whitelisted,
    sponsored: server.featured,
    hostedByBirdflop: server.verified || server.birdflopHosted,
    votes: { month: server.monthlyVotes, total: server.totalVotes },
    // Null until the listing has been checked for the first time.
    status: status && {
      online: status.online,
      players: status.players,
      version: status.version,
      motd: status.motd?.clean ?? null,
    },
    createdAt: server.createdAt,
    updatedAt: server.updatedAt,
  };
}

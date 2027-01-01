// Shared constants for the server list / voting feature.
// Kept dependency-free so it can be imported from both the Drizzle schema
// (drizzle/schema.ts) and from route/component code.

import type { VotifierFailure } from './votifier';

// Curated gamemode tags. Admins can extend this list over time.
// Order here is the order shown in filter/select UIs.
export const SERVER_TAGS = [
  'Survival',
  'Skyblock',
  'Creative',
  'PvP',
  'PvE',
  'Factions',
  'Prison',
  'Minigames',
  'Bedwars',
  'Skywars',
  'Anarchy',
  'Towny',
  'Economy',
  'Roleplay',
  'Hardcore',
  'Vanilla',
  'Modded',
  'Adventure',
  'Parkour',
  'Earth',
  'KitPvP',
  'Lifesteal',
] as const;

export type ServerTag = (typeof SERVER_TAGS)[number];

export function isServerTag(value: unknown): value is ServerTag {
  return (
    typeof value === 'string' &&
    (SERVER_TAGS as readonly string[]).includes(value)
  );
}

// Server editions.
export const SERVER_EDITIONS = ['java', 'bedrock', 'both'] as const;
export type ServerEdition = (typeof SERVER_EDITIONS)[number];

export function isServerEdition(value: unknown): value is ServerEdition {
  return (
    typeof value === 'string' &&
    (SERVER_EDITIONS as readonly string[]).includes(value)
  );
}

export const EDITION_LABELS: Record<ServerEdition, string> = {
  java: 'Java',
  bedrock: 'Bedrock',
  both: 'Java & Bedrock',
};

// Where a server is hosted, so players can judge their ping.
export const SERVER_REGIONS = {
  na: 'North America',
  sa: 'South America',
  eu: 'Europe',
  as: 'Asia',
  oc: 'Oceania',
  af: 'Africa',
  me: 'Middle East',
} as const;
export type ServerRegion = keyof typeof SERVER_REGIONS;

export function isServerRegion(value: unknown): value is ServerRegion {
  return typeof value === 'string' && Object.hasOwn(SERVER_REGIONS, value);
}

// Languages spoken in a server's chat (ISO 639-1).
export const SERVER_LANGUAGES = {
  en: 'English',
  ar: 'Arabic',
  zh: 'Chinese',
  cs: 'Czech',
  da: 'Danish',
  nl: 'Dutch',
  fi: 'Finnish',
  fr: 'French',
  de: 'German',
  hi: 'Hindi',
  hu: 'Hungarian',
  id: 'Indonesian',
  it: 'Italian',
  ja: 'Japanese',
  ko: 'Korean',
  no: 'Norwegian',
  pl: 'Polish',
  pt: 'Portuguese',
  ro: 'Romanian',
  ru: 'Russian',
  es: 'Spanish',
  sv: 'Swedish',
  th: 'Thai',
  tr: 'Turkish',
  uk: 'Ukrainian',
  vi: 'Vietnamese',
} as const;
export type ServerLanguage = keyof typeof SERVER_LANGUAGES;

export function isServerLanguage(value: unknown): value is ServerLanguage {
  return typeof value === 'string' && Object.hasOwn(SERVER_LANGUAGES, value);
}

// Who can join. Both are opt-in facts from the owner: a listing without them
// has not said, so it is never described as premium-only or open.
export const SERVER_ACCESS = {
  cracked: 'Cracked accounts allowed',
  whitelisted: 'Whitelisted',
} as const;
export type ServerAccess = keyof typeof SERVER_ACCESS;

export function isServerAccess(value: unknown): value is ServerAccess {
  return typeof value === 'string' && Object.hasOwn(SERVER_ACCESS, value);
}

// What someone may do with a listing. Managers edit it. Deleting it, handing
// it over, choosing managers and reading the saved Votifier token are up to
// its owner and to site admins. Enforced in ./access.
export type ServerRole = 'owner' | 'admin' | 'manager';

export function isOwnerRole(role: ServerRole | null | undefined): boolean {
  return role === 'owner' || role === 'admin';
}

/** Whether a listing's sponsorship is on right now. */
export function isSponsored(
  server: { featured: boolean; featuredUntil: Date | null },
  now = Date.now()
): boolean {
  return (
    server.featured &&
    (!server.featuredUntil || server.featuredUntil.getTime() > now)
  );
}

// Sort options for the public listing.
// "votes" = current-month votes (the default ranking).
export const SERVER_SORTS = [
  'votes',
  'players',
  'newest',
  'allTimeVotes',
] as const;
export type ServerSort = (typeof SERVER_SORTS)[number];

export function isServerSort(value: unknown): value is ServerSort {
  return (
    typeof value === 'string' &&
    (SERVER_SORTS as readonly string[]).includes(value)
  );
}

// Default port numbers used when an owner omits a port.
export const DEFAULT_JAVA_PORT = 25565;
export const DEFAULT_BEDROCK_PORT = 19132;
export const DEFAULT_VOTIFIER_PORT = 8192;

// How long (ms) a username+server (and ip+server) vote stays on cooldown.
export const VOTE_COOLDOWN_MS = 24 * 60 * 60 * 1000;

// How long (ms) before the same user/IP can report the same server again.
export const REPORT_COOLDOWN_MS = 24 * 60 * 60 * 1000;

// Minimum gap (ms) between owner-initiated Votifier test votes.
export const TEST_VOTE_COOLDOWN_MS = 10 * 1000;

// Owner-facing messages per failure category; the raw Votifier error can
// carry text from the remote end, so it is only logged.
export const VOTIFIER_ERRORS: Record<VotifierFailure, string> = {
  connect:
    'Could not connect to the Votifier host and port. Check that NuVotifier is running and reachable.',
  timeout: 'The Votifier server did not respond in time.',
  protocol:
    'That host and port did not answer as a NuVotifier (v2) server. Check the port.',
  rejected:
    'The Votifier server rejected the vote. Check that the token is correct. If it is, update your Votifier plugin.',
  internal: 'The vote could not be sent. Please try again.',
};

// How long (ms) an invite to manage a listing can be accepted.
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

// Minimum gap (ms) between one account's attempts to claim a listing.
export const CLAIM_COOLDOWN_MS = 5 * 1000;

// Minimum gap (ms) between owner-initiated ServersPulse link/verify calls
// (each one hits the anonymous, IP-rate-limited ServersPulse API).
export const SERVERSPULSE_ACTION_COOLDOWN_MS = 10 * 1000;

// ServersPulse integration (see src/util/serverlist/serverspulse.ts). These
// live here so client components can import them without pulling the
// server-only fetch/DB module into browser bundles.
export const SERVERSPULSE_SITE_URL = 'https://serverspulse.com';
// Shown to the owner in their ServersPulse "Connected sites" panel — it is
// what they look at when deciding whether to disconnect us, so it must be a
// name they recognise. A label only; it grants nothing.
export const SERVERSPULSE_CONSUMER_NAME = 'birdflop.com';
// Below this much telemetry coverage in the 28-day window, the hour-of-day
// profile is statistically meaningless and must not be rendered.
export const MIN_PROFILE_COVERAGE_DAYS = 7;

// Field length limits, enforced on submit/edit.
export const LIMITS = {
  name: 50,
  description: 2000,
  shortDescription: 150,
  maxTags: 5,
  maxLanguages: 5,
  url: 300,
  version: 8,
  // Listings per account, to bound spam from a single login.
  maxServersPerOwner: 10,
  // Bounds on the hidden-plugins list (ids are short platform ids/slugs).
  maxHiddenPlugins: 500,
  pluginId: 100,
  // Bounds on a listing's stored plugin list (written via
  // updateServerListData from the plugins page).
  maxPlugins: 500,
  pluginName: 100,
  // Serialized size cap for a listing's RGBirdflop title preset.
  rgbPresetBytes: 4000,
  // Uploaded banner image.
  bannerBytes: 2 * 1024 * 1024,
  // People per listing, and unused invite links at a time.
  maxManagers: 10,
  maxInvites: 5,
  // Previous slugs kept per listing. Each one is reserved, so without a bound
  // renaming over and over would use up names.
  maxOldSlugs: 10,
} as const;

/** Image formats a banner can be uploaded in, by the extension it gets. */
export const UPLOAD_TYPES = {
  png: 'image/png',
  jpg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
} as const;
export type UploadExtension = keyof typeof UPLOAD_TYPES;

// Slugs that collide with static routes under /serverlist/ and so can never
// be handed out to a listing.
export const RESERVED_SLUGS: readonly string[] = ['submit', 'id', 'invite'];

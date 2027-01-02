// Checks for what authors send. The publish form applies the same limits, but
// types and limits don't survive the trip to the server.

import {
  CATEGORIES,
  GAME_VERSIONS,
  LICENSES,
  LIMITS,
  PLATFORMS,
  type Category,
  type Channel,
  type GameVersion,
  type License,
  type Platform,
  type PluginLinks,
} from './types';

type Result<T> = { value: T } | { error: string };

const CHANNELS = ['release', 'beta', 'alpha'];
const LINKS = ['source', 'issues', 'wiki', 'discord'] as const;

const text = (value: unknown) =>
  typeof value === 'string' ? value.trim() : '';

/** The known values that were picked, in their usual order. */
function picked<T extends string>(value: unknown, known: readonly string[]) {
  return Array.isArray(value)
    ? (known.filter((k) => value.includes(k)) as T[])
    : [];
}

function names(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const valid = value.map(text).filter((n) => /^[\w .+-]{1,64}$/.test(n));
  return [...new Set(valid)].slice(0, LIMITS.dependencies);
}

/** Only web links. Others, like javascript:, could run code when clicked. */
export function webLink(value: unknown): string | null {
  const link = text(value);
  if (link.length > LIMITS.link || !URL.canParse(link)) return null;
  return /^https?:$/.test(new URL(link).protocol) ? link : null;
}

/** A file name that is safe in a header and on any system. */
export function jarName(value: unknown): string {
  const base = text(value)
    .replace(/\.jar$/i, '')
    .replace(/[^\w.+-]+/g, '-')
    .replace(/^[.-]+/, '')
    .slice(0, 100);
  return `${base || 'plugin'}.jar`;
}

export function checkDetails(input: unknown) {
  const data = (input ?? {}) as Record<string, unknown>;
  const name = text(data.name);
  const summary = text(data.summary);
  const body = text(data.body);
  const categories = picked<Category>(data.categories, Object.keys(CATEGORIES));
  const license = text(data.license);

  const fail = (error: string): Result<never> => ({ error });
  if (!name || name.length > LIMITS.name)
    return fail(`The name has to be 1 to ${LIMITS.name} characters.`);
  if (summary.length < LIMITS.minSummary || summary.length > LIMITS.summary)
    return fail(
      `The summary has to be ${LIMITS.minSummary} to ${LIMITS.summary} characters.`
    );
  if (body.length < LIMITS.minBody || body.length > LIMITS.body)
    return fail(
      `The description has to be ${LIMITS.minBody} to ${LIMITS.body.toLocaleString('en-US')} characters.`
    );
  if (!categories.length || categories.length > LIMITS.categories)
    return fail(`Choose 1 to ${LIMITS.categories} categories.`);
  if (!(LICENSES as readonly string[]).includes(license))
    return fail('Choose a license.');

  const given = (data.links ?? {}) as Record<string, unknown>;
  const links: PluginLinks = {};
  for (const key of LINKS) {
    if (!text(given[key])) continue;
    const link = webLink(given[key]);
    if (!link) return fail('Links have to start with https:// or http://.');
    links[key] = link;
  }
  return {
    value: {
      name,
      summary,
      body,
      categories,
      license: license as License,
      links,
    },
  };
}

export function checkVersion(input: unknown) {
  const data = (input ?? {}) as Record<string, unknown>;
  const number = text(data.number);
  const platforms = picked<Platform>(data.platforms, Object.keys(PLATFORMS));
  const gameVersions = picked<GameVersion>(data.gameVersions, GAME_VERSIONS);
  const changes = text(data.changes);
  const channel = text(data.channel);

  const fail = (error: string): Result<never> => ({ error });
  if (!/^[\w.+-]+$/.test(number) || number.length > LIMITS.versionNumber)
    return fail(
      'The version number can use letters, numbers, dots, dashes, underscores, and plus signs.'
    );
  if (!CHANNELS.includes(channel)) return fail('Choose a channel.');
  if (!platforms.length) return fail('Choose at least one platform.');
  if (!gameVersions.length) return fail('Choose at least one game version.');
  if (changes.length > LIMITS.changes)
    return fail(`The changelog can be up to ${LIMITS.changes} characters.`);
  return {
    value: {
      number,
      channel: channel as Channel,
      platforms,
      gameVersions,
      forwardCompatible: data.forwardCompatible === true,
      changes,
      fileName: jarName(data.fileName),
      requires: names(data.requires),
      optional: names(data.optional),
    },
  };
}

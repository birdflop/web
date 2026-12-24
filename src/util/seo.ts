// Shared SEO helpers: one canonical origin, safe JSON-LD, and the indexable
// views of the server list.

import { isServerTag, type ServerTag } from '~/util/serverlist/constants';

/**
 * The one origin search engines should index. The site answers on both
 * birdflop.com and www.birdflop.com; canonical URLs, og:url and the sitemap
 * all point here so the two hosts consolidate instead of competing.
 */
export const SITE_ORIGIN = 'https://birdflop.com';

export function absoluteUrl(path: string): string {
  return `${SITE_ORIGIN}${path.startsWith('/') ? '' : '/'}${path}`;
}

/**
 * Serialize JSON-LD for an inline <script>. Listing names and descriptions
 * are user-written, so `<` is escaped: a literal "</script>" would otherwise
 * close the tag and let the rest run as HTML. U+2028/2029 are escaped for
 * older JS parsers.
 */
export function jsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function jsonLdScript(data: unknown) {
  return { props: { type: 'application/ld+json' }, script: jsonLd(data) };
}

// ---------- Server list views ----------

export type ListEdition = 'java' | 'bedrock' | 'all';

export interface ServerListView {
  tag: ServerTag | null;
  edition: ListEdition;
  version: string;
  page: number;
}

/**
 * The filters that define a distinct, indexable page (tag, edition, version,
 * page). Search, sort, page size and the online/verified toggles only reorder
 * or narrow the same page, so they are left out of the canonical URL.
 */
export function serverListView(searchParams: URLSearchParams): ServerListView {
  const tagParam = searchParams.get('tag');
  const editionParam = searchParams.get('edition');
  const pageParam = parseInt(searchParams.get('page') || '1', 10);
  return {
    tag: tagParam && isServerTag(tagParam) ? tagParam : null,
    edition:
      editionParam === 'java' || editionParam === 'bedrock'
        ? editionParam
        : 'all',
    version: indexableVersion(searchParams.get('version')),
    page: Number.isFinite(pageParam) ? Math.max(1, pageParam) : 1,
  };
}

/**
 * The version filter is free text. Only a real version number ("1.21",
 * "1.21.4") may reach titles, headings and canonical URLs, so arbitrary text
 * in a crafted link can't become an indexable page.
 */
export function indexableVersion(value: string | null | undefined): string {
  const v = (value ?? '').trim();
  return /^\d{1,2}\.\d{1,2}(\.\d{1,2})?$/.test(v) ? v : '';
}

/** Canonical path + query for a server list view, in a fixed param order. */
export function serverListCanonicalPath(view: ServerListView): string {
  const params = new URLSearchParams();
  if (view.tag) params.set('tag', view.tag);
  if (view.edition !== 'all') params.set('edition', view.edition);
  if (view.version) params.set('version', view.version);
  if (view.page > 1) params.set('page', String(view.page));
  const query = params.toString();
  return `/serverlist/${query ? `?${query}` : ''}`;
}

/** "Bedrock Survival Minecraft Servers", "1.21 Minecraft Servers", ... */
export function serverListHeading(view: Omit<ServerListView, 'page'>): string {
  const parts: string[] = [];
  if (view.edition === 'java') parts.push('Java');
  if (view.edition === 'bedrock') parts.push('Bedrock');
  if (view.version) parts.push(view.version);
  if (view.tag) parts.push(view.tag);
  return parts.length
    ? `${parts.join(' ')} Minecraft Servers`
    : 'Minecraft Server List';
}

/** "December 2026", in UTC like the monthly vote reset. */
export function monthLabel(now: Date): string {
  return now.toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/** First pages name the month, because the ranking restarts every month. */
export function serverListTitle(view: ServerListView, now: Date): string {
  const heading = serverListHeading(view);
  const isMain = heading === 'Minecraft Server List';
  if (view.page > 1)
    return isMain
      ? `Minecraft Server List - Page ${view.page} - Birdflop`
      : `${heading} - Page ${view.page} - Birdflop Server List`;
  return isMain
    ? `Minecraft Server List: Top Servers, ${monthLabel(now)} - Birdflop`
    : `Top ${heading}, ${monthLabel(now)} - Birdflop`;
}

export function serverListDescription(
  view: ServerListView,
  total: number
): string {
  const heading = serverListHeading(view);
  if (heading === 'Minecraft Server List')
    return `Find a Minecraft server to join${total > 0 ? ` from ${total} listed` : ''}. Java and Bedrock servers by gamemode, with IPs, live player counts and a ranking by votes that resets every month.`;
  const count = total > 0 ? `${total} ` : '';
  return `Browse ${count}${heading.replace(/ Servers$/, ' servers')} with IPs, live status and player counts, ranked by this month's votes.`;
}

export function listingTitle(name: string): string {
  return `${name} Minecraft Server: IP, Status and Votes - Birdflop`;
}

/** Leads with the address, which is what people look a server up for. */
export function listingDescription(
  name: string,
  address: string | null,
  summary: string
): string {
  return `${name} server IP${address ? `: ${address}` : ''}. ${summary}`
    .slice(0, 200)
    .trim();
}

/** Parses a docs page's MM-DD-YYYY date. */
export function docsDate(value: string | undefined): Date | undefined {
  const m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(value ?? '');
  return m ? new Date(Date.UTC(+m[3], +m[1] - 1, +m[2])) : undefined;
}

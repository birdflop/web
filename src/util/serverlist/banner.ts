// The embeddable banner: a 468x60 SVG with a listing's live status and rank.

import { eq, sql } from 'drizzle-orm';
import {
  serverStatus,
  servers,
  serverVotes,
  type AppDatabase,
} from '~/util/db';
import { startOfMonthMs } from './queries';
import { storedRowToStatus } from './status';
import type { BannerTheme } from './bannerEmbed';
import { formatBedrockAddress, formatJavaAddress } from './validation';

export { isBannerTheme } from './bannerEmbed';

/** A listing id from a URL segment, or null when it isn't one. */
export function parseServerId(value: string | undefined): number | null {
  return value && /^[1-9]\d{0,9}$/.test(value) ? Number(value) : null;
}

export interface BannerData {
  name: string;
  address: string | null;
  icon: string | null;
  /** Null while the listing has never been polled. */
  online: boolean | null;
  players: number;
  maxPlayers: number;
  monthlyVotes: number;
  /** Place by votes this month; null without any. */
  rank: number | null;
}

/** A listing's votes this month and its place by them; null without any. */
export async function getMonthlyRank(
  db: AppDatabase,
  serverId: number
): Promise<Pick<BannerData, 'monthlyVotes' | 'rank'>> {
  const votes = await db.get<{ votes: number; ahead: number }>(sql`
    WITH monthly AS (
      SELECT ${serverVotes.serverId} AS id, COUNT(*) AS votes
      FROM ${serverVotes}
      WHERE ${serverVotes.createdAt} >= ${startOfMonthMs()}
      GROUP BY ${serverVotes.serverId}
    ), mine AS (
      SELECT COALESCE((SELECT votes FROM monthly WHERE id = ${serverId}), 0) AS votes
    )
    SELECT mine.votes AS votes,
      (SELECT COUNT(*) FROM monthly WHERE monthly.votes > mine.votes) AS ahead
    FROM mine`);
  const monthlyVotes = Number(votes?.votes ?? 0);
  return {
    monthlyVotes,
    rank: monthlyVotes > 0 ? Number(votes?.ahead ?? 0) + 1 : null,
  };
}

export async function getBannerData(
  db: AppDatabase,
  serverId: number
): Promise<BannerData | null> {
  const row = await db
    .select({ server: servers, status: serverStatus })
    .from(servers)
    .leftJoin(serverStatus, eq(serverStatus.serverId, servers.id))
    .where(eq(servers.id, serverId))
    .get();
  if (!row) return null;
  const status = storedRowToStatus(row.status);

  return {
    name: row.server.name,
    address: formatJavaAddress(row.server) ?? formatBedrockAddress(row.server),
    icon: status?.icon ?? null,
    online: status ? status.online : null,
    players: status?.players.online ?? 0,
    maxPlayers: status?.players.max ?? 0,
    ...(await getMonthlyRank(db, serverId)),
  };
}

const THEMES: Record<
  BannerTheme,
  { bg: string; border: string; text: string; muted: string; accent: string }
> = {
  dark: {
    bg: '#111827',
    border: '#1f2937',
    text: '#f9fafb',
    muted: '#9ca3af',
    accent: '#54daf4',
  },
  light: {
    bg: '#ffffff',
    border: '#d1d5db',
    text: '#111827',
    muted: '#4b5563',
    accent: '#1d4ed8',
  },
};

function escapeXml(value: string): string {
  return (
    value
      // Control characters are not allowed in XML at all.
      .replace(/[\p{Cc}\ufffe\uffff]/gu, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;')
  );
}

/** Cut text to a width budget; characters past Latin/Cyrillic count double. */
function fit(value: string, max: number): string {
  let width = 0;
  let out = '';
  for (const char of value) {
    width += char.codePointAt(0)! > 0x10ff ? 2 : 1;
    if (width > max) return `${out.trimEnd()}…`;
    out += char;
  }
  return out;
}

// Favicons come from the server being pinged, so only a plain PNG is embedded.
const ICON_RE = /^data:image\/png;base64,[A-Za-z0-9+/=\s]+$/;

export function renderBanner(data: BannerData, theme: BannerTheme): string {
  const c = THEMES[theme];
  const name = escapeXml(fit(data.name, 24));
  const address = data.address && escapeXml(fit(data.address, 36));
  // By code point, so an emoji isn't cut in half.
  const initial = String.fromCodePoint(
    data.name.codePointAt(0) ?? 63
  ).toUpperCase();
  const icon =
    data.icon && ICON_RE.test(data.icon)
      ? `<image href="${data.icon.replace(/\s/g, '')}" x="8" y="8" width="44" height="44" style="image-rendering:pixelated"/>`
      : `<rect x="8" y="8" width="44" height="44" rx="6" fill="${c.border}"/><text x="30" y="38" text-anchor="middle" font-size="22" font-weight="700" fill="${c.muted}">${escapeXml(initial)}</text>`;
  const players = `${data.players.toLocaleString('en-US')} / ${data.maxPlayers.toLocaleString('en-US')} online`;
  const status =
    data.online === null
      ? ''
      : `<text x="458" y="21" text-anchor="end" font-size="12" font-weight="600" fill="${c.text}"><tspan fill="${data.online ? '#22c55e' : '#ef4444'}">●</tspan> ${data.online ? players : 'Offline'}</text>`;
  const votes = data.rank
    ? `#${data.rank} with ${data.monthlyVotes.toLocaleString('en-US')} ${data.monthlyVotes === 1 ? 'vote' : 'votes'} this month`
    : 'Vote for us this month';
  const label = escapeXml(
    [
      data.name,
      data.online === null ? null : data.online ? players : 'offline',
      votes,
    ]
      .filter(Boolean)
      .join(', ')
  );

  return `<svg xmlns="http://www.w3.org/2000/svg" width="468" height="60" viewBox="0 0 468 60" role="img" aria-label="${label}" font-family="system-ui,-apple-system,'Segoe UI',Roboto,sans-serif"><rect x=".5" y=".5" width="467" height="59" rx="8" fill="${c.bg}" stroke="${c.border}"/>${icon}<text x="62" y="27" font-size="16" font-weight="700" fill="${c.text}">${name}</text>${
    address
      ? `<text x="62" y="46" font-size="11" font-family="ui-monospace,Menlo,Consolas,monospace" fill="${c.muted}">${address}</text>`
      : ''
  }${status}<text x="458" y="36" text-anchor="end" font-size="11" fill="${c.muted}">${votes}</text><text x="458" y="51" text-anchor="end" font-size="11" font-weight="600" fill="${c.accent}">birdflop.com</text></svg>`;
}

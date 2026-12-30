import { $, component$, Slot } from '@qwik.dev/core';
import {
  routeLoader$,
  Link,
  type DocumentHead,
  type DocumentHeadValue,
} from '@qwik.dev/router';
import { eq } from 'drizzle-orm';
import Globe from 'lucide-icons-qwik/icons/Globe';
import ServerIcon from 'lucide-icons-qwik/icons/Server';
import { trackServerListAction } from '~/util/googleAds';
import Output from '~/components/Elements/Output';
import ArrowLeft from 'lucide-icons-qwik/icons/ArrowLeft';
import Clock from 'lucide-icons-qwik/icons/Clock';
import Calendar from 'lucide-icons-qwik/icons/Calendar';
import Trophy from 'lucide-icons-qwik/icons/Trophy';
import User from 'lucide-icons-qwik/icons/User';
import Info from 'lucide-icons-qwik/icons/Info';
import Palette from 'lucide-icons-qwik/icons/Palette';
import DoorOpen from 'lucide-icons-qwik/icons/DoorOpen';
import Languages from 'lucide-icons-qwik/icons/Languages';
import MapPin from 'lucide-icons-qwik/icons/MapPin';
import Laptop from 'lucide-icons-qwik/icons/Laptop';
import Smartphone from 'lucide-icons-qwik/icons/Smartphone';
import Blocks from 'lucide-icons-qwik/icons/Blocks';
import SiDiscord from 'simple-icons-qwik/icons/SiDiscord';
import { generateHead } from '~/root';
import {
  absoluteUrl,
  jsonLdScript,
  listingDescription,
  listingTitle,
} from '~/util/seo';
import { getDB, servers, users } from '~/util/db';
import { getLiveOrStoredStatus } from '~/util/serverlist/status';
import { renderBBCode, stripBBCode } from '~/util/serverlist/bbcode';
import {
  formatBedrockAddress,
  formatJavaAddress,
} from '~/util/serverlist/validation';
import {
  SERVER_ACCESS,
  SERVER_LANGUAGES,
  SERVER_REGIONS,
} from '~/util/serverlist/constants';
import {
  birdflopCheckIsStale,
  refreshBirdflopHosted,
} from '~/util/serverlist/birdflop';
import { getPublicServersPulseStats } from '~/util/serverlist/serverspulse';
import { getServerHistory } from '~/util/serverlist/history';
import HistoryPanel from '~/components/ServerList/HistoryPanel';
import ServersPulsePanel from '~/components/ServerList/ServersPulsePanel';
import MotdText from '~/components/Elements/MotdText';
import {
  getServerVoteCounts,
  toPublicOwner,
  toPublicServer,
} from '~/util/serverlist/queries';
import { useIsAdmin } from '~/routes/layout';
import { getServerRole } from '~/util/serverlist/access';
import { bannerSrc } from '~/util/serverlist/api';
import { movedOrMissing } from '~/util/serverlist/slugs';
import ServerCard from '~/components/ServerList/ServerCard';
import VoteSection from '~/components/ServerList/VoteSection';
import BannerPanel from '~/components/ServerList/BannerPanel';
import ClaimPanel from '~/components/ServerList/ClaimPanel';
import ServerControls from '~/components/ServerList/ServerControls';
import PluginCard from '~/components/plugins/PluginCard';
import { getPluginDetails } from '~/util/plugins/details';

export const useServer = routeLoader$(async (event) => {
  const db = getDB();
  const server = await db
    .select({ server: servers, owner: users })
    .from(servers)
    .where(eq(servers.slug, event.params.slug))
    .leftJoin(users, eq(users.id, servers.ownerId))
    .get();

  if (!server) throw await movedOrMissing(event, db);

  // Lazily re-verify the auto-detected Birdflop badge (at most once/day) so
  // it follows servers that migrate on or off Birdflop without a cron.
  let serverRow = server.server;
  if (birdflopCheckIsStale(serverRow)) {
    const hosted = await refreshBirdflopHosted(db, event.env, serverRow);
    serverRow = { ...serverRow, birdflopHosted: hosted };
  }

  const [role, votes, status, serverspulse, plugins, history] =
    await Promise.all([
      getServerRole(db, event, serverRow),
      getServerVoteCounts(db, serverRow.id),
      // One live ping, falling back to the cron-polled status if it fails.
      getLiveOrStoredStatus(db, serverRow),
      // Cached ServersPulse payload written by the background poller — a pure
      // D1 read (never fetches upstream), null when not connected.
      getPublicServersPulseStats(db, serverRow.id),
      // Public view: only public, non-hidden plugins (see toPublicServer).
      getPluginDetails(toPublicServer(serverRow).plugins),
      getServerHistory(db, serverRow.id),
    ]);

  // Strip Votifier secrets and the owner's account details before the row
  // enters the loader payload — it is visible to every visitor.
  return {
    server: toPublicServer(serverRow),
    // What the person viewing the page may do with it.
    role,
    owner: toPublicOwner(server.owner),
    status,
    serverspulse,
    plugins,
    history,
    ...votes,
    sitekey: event.env.get('TURNSTILE_SITEKEY') ?? '',
  };
});

const StatRow = component$<{ label: string; value: string }>(
  ({ label, value }) => (
    <div class="serverlist-stat-row">
      <span class="serverlist-stat-label">
        <Slot />
        {label}
      </span>
      <span class="truncate font-bold">{value}</span>
    </div>
  )
);

const ConnectRow = component$<{
  label: string;
  address: string;
  slug: string;
  isBedrock?: boolean;
}>(({ label, address, slug, isBedrock }) => (
  <div class="flex items-center gap-2 text-sm">
    <span class="text-lum-text-secondary flex w-20 shrink-0 items-center gap-1.5">
      {isBedrock ? <Smartphone size={14} /> : <Laptop size={14} />}
      {label}
    </span>
    <Output
      compact
      value={address}
      class="lum-bg-lum-input-bg/40 hover:lum-bg-lum-input-bg/60 rounded-lum-1 min-w-0 cursor-pointer p-1.5 px-2 text-left font-mono text-xs break-all backdrop-brightness-150 backdrop-saturate-150"
      onCopy$={$(() => trackServerListAction('Server IP Copy', slug))}
    />
  </div>
));

export default component$(() => {
  const data = useServer().value;
  const s = data.server;
  const isAdminSig = useIsAdmin();
  const javaAddr = formatJavaAddress(s);
  const bedrockAddr = formatBedrockAddress(s);

  return (
    <section class="page-container">
      <div class="mb-2 flex items-center justify-between">
        <Link href="/serverlist" class="serverlist-back-link">
          <ArrowLeft size={16} />
          Back to server list
        </Link>

        <ServerControls
          serverId={s.id}
          slug={s.slug}
          role={data.role}
          isAdmin={isAdminSig.value}
          verified={s.verified}
          featured={s.featured}
          featuredUntil={s.featuredUntil}
        />
      </div>

      <ServerCard
        server={{
          ...s,
          monthlyVotes: data.monthlyVotes,
          totalVotes: data.totalVotes,
          owner: data.owner,
        }}
        status={data.status}
        detailPage
      />

      <div class="mt-4 grid gap-4 md:grid-cols-3">
        <div class="flex min-w-0 flex-col gap-4 md:col-span-2">
          {data.status?.motd && (
            <div class="serverlist-motd">
              <MotdText text={data.status.motd.raw} class="motd-ingame-text" />
            </div>
          )}
          <div class="lum-card">
            <h2 class="serverlist-panel-heading">
              <Info size={20} />
              About
            </h2>
            <div
              class="[&_a]:text-lum-accent [&_img]:rounded-lum-1 [&_blockquote]:border-lum-border/40 [&_blockquote]:text-lum-text-secondary [&_code]:bg-lum-input-bg/40 text-sm leading-relaxed break-words [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_code]:rounded [&_code]:px-1 [&_img]:my-2 [&_ul]:list-disc [&_ul]:pl-5"
              dangerouslySetInnerHTML={renderBBCode(s.description)}
            />
          </div>

          <div class="lum-card gap-2">
            <h2 class="serverlist-panel-heading">
              <ServerIcon size={20} />
              Connect
            </h2>
            {javaAddr && (
              <ConnectRow label="Java" address={javaAddr} slug={s.slug} />
            )}
            {bedrockAddr && (
              <ConnectRow
                label="Bedrock"
                address={bedrockAddr}
                slug={s.slug}
                isBedrock
              />
            )}
            {data.status && (
              <p class="text-lum-text-secondary mt-1 flex items-center gap-1.5 text-xs">
                <Clock size={12} class="shrink-0" />
                Status cached for up to 2 minutes.
              </p>
            )}
          </div>

          {data.history && <HistoryPanel history={data.history} />}

          {data.serverspulse && <ServersPulsePanel stats={data.serverspulse} />}

          {data.role && <BannerPanel serverId={s.id} name={s.name} />}
        </div>

        <div class="flex flex-col gap-4">
          <VoteSection
            serverId={s.id}
            slug={s.slug}
            sitekey={data.sitekey}
            monthlyVotes={data.monthlyVotes}
            unclaimed={!s.ownerId}
          />
          <div class="lum-card gap-2 text-sm">
            <StatRow
              label="Votes this month"
              value={data.monthlyVotes.toLocaleString()}
            >
              <Calendar size={16} />
            </StatRow>
            <StatRow
              label="All-time votes"
              value={data.totalVotes.toLocaleString()}
            >
              <Trophy size={16} />
            </StatRow>
            {s.region && (
              <StatRow label="Region" value={SERVER_REGIONS[s.region]}>
                <MapPin size={16} />
              </StatRow>
            )}
            {s.languages.length > 0 && (
              <StatRow
                label={s.languages.length > 1 ? 'Languages' : 'Language'}
                value={s.languages.map((l) => SERVER_LANGUAGES[l]).join(', ')}
              >
                <Languages size={16} />
              </StatRow>
            )}
            {(['cracked', 'whitelisted'] as const).map(
              (access) =>
                s[access] && (
                  <StatRow
                    key={access}
                    label="Access"
                    value={SERVER_ACCESS[access]}
                  >
                    <DoorOpen size={16} />
                  </StatRow>
                )
            )}
            {(data.owner?.name || !s.ownerId) && (
              <StatRow label="Owner" value={data.owner?.name || 'Unclaimed'}>
                <User size={16} />
              </StatRow>
            )}
          </div>
          <div class="flex flex-wrap gap-2">
            {s.website && (
              <a
                href={s.website}
                target="_blank"
                rel="noopener noreferrer nofollow"
                class="serverlist-link-btn"
              >
                <Globe size={18} />
                Website
              </a>
            )}
            {s.discord && (
              <a
                href={s.discord}
                target="_blank"
                rel="noopener noreferrer nofollow"
                class="serverlist-link-btn"
              >
                <SiDiscord class="fill-current" size={18} />
                Discord
              </a>
            )}
            <Link
              href={`/resources/rgb?s=${s.slug}`}
              class="serverlist-link-btn"
            >
              <Palette size={18} />
              RGB Gradient
            </Link>
          </div>
          {!s.ownerId && <ClaimPanel serverId={s.id} />}
          {data.plugins.length > 0 && (
            <div class="lum-card gap-3">
              <h2 class="serverlist-panel-heading">
                <Blocks size={20} /> Plugins ({data.plugins.length})
              </h2>
              {/* p-1/-m-1 leaves room for the hover scale so it isn't clipped */}
              <div class="-m-1 flex max-h-96 flex-col gap-2 overflow-y-auto p-1">
                {data.plugins.map((plugin) => {
                  // isolate goes on the wrapper, not the card: the card's -z-1
                  // blurred icon then paints above this section's background
                  // but still under the card's own translucent background,
                  // matching the plugin updater.
                  const card = (
                    <PluginCard plugin={plugin} noActions noDescription />
                  );
                  return plugin.url ? (
                    <a
                      key={String(plugin.id)}
                      href={plugin.url}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                      class="isolate flex transition-transform hover:scale-[1.01]"
                    >
                      {card}
                    </a>
                  ) : (
                    <div key={String(plugin.id)} class="isolate flex">
                      {card}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
});

export const head: DocumentHead = ({ resolveValue }) => {
  const data = resolveValue(useServer);
  const s = data.server;
  const url = absoluteUrl(`/serverlist/${s.slug}/`);
  const description =
    s.shortDescription || stripBBCode(s.description).slice(0, 150);

  // schema.org GameServer: lets search and AI answers quote the address,
  // live player count and status accurately. Only facts the page shows.
  const gameServer = {
    '@context': 'https://schema.org',
    '@type': 'GameServer',
    '@id': `${url}#server`,
    name: s.name,
    url,
    description: stripBBCode(s.description).slice(0, 500) || description,
    ...(s.bannerUrl ? { image: bannerSrc(s.bannerUrl) } : {}),
    game: {
      '@type': 'VideoGame',
      name: 'Minecraft',
      ...(s.edition === 'java'
        ? { gamePlatform: 'Minecraft: Java Edition' }
        : s.edition === 'bedrock'
          ? { gamePlatform: 'Minecraft: Bedrock Edition' }
          : {
              gamePlatform: [
                'Minecraft: Java Edition',
                'Minecraft: Bedrock Edition',
              ],
            }),
    },
    ...(data.status
      ? {
          serverStatus: data.status.online
            ? 'https://schema.org/OnlineServerStatus'
            : 'https://schema.org/OfflineTemporarilyServerStatus',
          ...(data.status.online
            ? { playersOnline: data.status.players.online }
            : {}),
        }
      : {}),
    ...(s.tags?.length ? { keywords: s.tags.join(', ') } : {}),
    ...([s.website, s.discord].some(Boolean)
      ? { sameAs: [s.website, s.discord].filter(Boolean) }
      : {}),
  };

  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Server List',
        item: absoluteUrl('/serverlist/'),
      },
      { '@type': 'ListItem', position: 2, name: s.name, item: url },
    ],
  };

  return generateHead({
    title: listingTitle(s.name),
    description: listingDescription(
      s.name,
      formatJavaAddress(s) ?? formatBedrockAddress(s),
      description
    ),
    image: s.bannerUrl || undefined,
    head: {
      scripts: [jsonLdScript(gameServer), jsonLdScript(breadcrumbs)],
    },
  }) as DocumentHeadValue;
};

import { $, component$, useSignal, useVisibleTask$ } from '@qwik.dev/core';
import { Link } from '@qwik.dev/router';
import Star from 'lucide-icons-qwik/icons/Star';
import Users from 'lucide-icons-qwik/icons/Users';
import ChevronUp from 'lucide-icons-qwik/icons/ChevronUp';
import Hash from 'lucide-icons-qwik/icons/Hash';
import type { PublicServerWithVotes } from '~/util/serverlist/queries';
import type { ServerStatus } from '~/util/serverlist/status';
import { rgbDefaults } from '@birdflop/rgbirdflop';
import RgbPreview from '~/components/rgbirdflop/RgbPreview';
import { stripBBCode } from '~/util/serverlist/bbcode';
import {
  formatBedrockAddress,
  formatJavaAddress,
  formatVersionRange,
  sanitizeRgbPreset,
} from '~/util/serverlist/validation';
import { EDITION_LABELS, isServerEdition } from '~/util/serverlist/constants';
import { trackServerListAction } from '~/util/googleAds';
import Output from '~/components/Elements/Output';
import MotdText from '~/components/Elements/MotdText';
import { getFormattingClasses } from '~/components/rgbirdflop/preview';
import { Birdflop } from '@luminescent/icons-qwik';

/** The card's name, with the listing's RGB preset when it has one. On the
 *  list it links to the server's page and its overlay makes the whole card
 *  clickable; on that page it's plain text. */
const ServerTitle = component$<{
  server: PublicServerWithVotes;
  titlePreset: ReturnType<typeof sanitizeRgbPreset> | null;
  link: boolean;
}>(({ server, titlePreset, link }) => {
  const name = titlePreset ? (
    <span
      class={{
        ...getFormattingClasses(
          titlePreset.baseFormatting,
          titlePreset.colorFormat?.class
        ),
      }}
    >
      <RgbPreview
        rgbStore={{
          ...rgbDefaults,
          ...titlePreset,
          text: server.name,
        }}
        shadowLength={2}
      />
    </span>
  ) : (
    server.name
  );
  return link ? (
    <Link href={`/serverlist/${server.slug}`} class="server-card-title">
      {name}
    </Link>
  ) : (
    <span class="server-card-name">{name}</span>
  );
});

interface ServerCardProps {
  server: PublicServerWithVotes;
  status: ServerStatus | null;
  rank?: number;
  /** Show all-time votes instead of this month's (matches that sort). */
  allTimeVotes?: boolean;
  /** The card at the top of the server's own page rather than on the list:
   *  the name is the page's <h1> and not a link (so the card isn't
   *  clickable), and there's no MOTD fallback for a missing banner since the
   *  page shows the full MOTD right under the card. */
  detailPage?: boolean;
}

/** Status dot, IP address, version, votes and player count. */
const ServerMeta = component$<Omit<ServerCardProps, 'rank'>>(
  ({ server, status, allTimeVotes = false, detailPage = false }) => {
    const versionText = formatVersionRange(
      server.minVersion,
      server.maxVersion,
      status?.version
    );
    const displayIp = formatJavaAddress(server) ?? formatBedrockAddress(server);
    const votes = allTimeVotes ? server.totalVotes : server.monthlyVotes;
    if (!displayIp && !versionText && !status && detailPage) return null;

    return (
      <div class="server-card-meta">
        <span
          class={{
            'server-card-status-dot': true,
            'bg-green-400 shadow-[0_0_0.5rem_rgba(74,222,128,0.6)]':
              status?.online,
            'bg-lum-text-secondary/40': !status?.online,
          }}
        />

        {status && !status.online && (
          <span class="text-lum-text-secondary">Offline</span>
        )}

        {displayIp && (
          <Output
            compact
            value={displayIp}
            class="server-card-ip"
            onCopy$={$(() =>
              trackServerListAction('Server IP Copy', server.slug)
            )}
          />
        )}

        {(server.verified || server.birdflopHosted) && (
          <span class="server-card-hosted" title="Hosted on Birdflop">
            <Birdflop size={12} fillGradient={['#54daf4', '#545eb6']} />
          </span>
        )}

        {versionText && (
          <span class="server-card-version font-mc">{versionText}</span>
        )}

        {/* The server's own page has a full votes panel */}
        {!detailPage && (
          <span
            class={{
              'server-card-players font-mc mx-1.5': true,
              'ml-auto': !versionText,
            }}
            title={allTimeVotes ? 'All-time votes' : 'Votes this month'}
          >
            <ChevronUp size={12} />
            {votes.toLocaleString()} {votes === 1 ? 'vote' : 'votes'}
          </span>
        )}

        {status?.online && (
          <span class="server-card-players font-mc">
            <Users size={12} />
            {status.players.online.toLocaleString()}
            <span class="opacity-50">
              / {status.players.max.toLocaleString()}
            </span>
          </span>
        )}
      </div>
    );
  }
);

export default component$<ServerCardProps>(
  ({ server, status, rank, allTimeVotes = false, detailPage = false }) => {
    const preview = server.shortDescription || stripBBCode(server.description);

    // Rows stored before presets were validated may hold anything, so a
    // malformed preset falls back to the plain name instead of breaking the card.
    const titlePreset = server.rgbPreset
      ? sanitizeRgbPreset(server.rgbPreset)
      : null;

    const editionLabel = isServerEdition(server.edition)
      ? EDITION_LABELS[server.edition]
      : server.edition;

    const bannerFailed = useSignal(false);
    const bannerRef = useSignal<HTMLImageElement>();
    // oxlint-disable-next-line qwik/no-use-visible-task
    useVisibleTask$(() => {
      const img = bannerRef.value;
      if (img?.complete && img.naturalWidth === 0) bannerFailed.value = true;
    });
    const showBanner = !!server.bannerUrl && !bannerFailed.value;

    return (
      // On the list, the whole card is clickable via the title link's
      // stretched ::after overlay.
      <div
        class={{
          'server-card': true,
          'ring-1 ring-yellow-500/40': server.featured,
        }}
      >
        {/* Blurred banner background (PluginCard style) */}
        {showBanner && (
          <img
            src={server.bannerUrl!}
            alt={`${server.name} banner background`}
            width={468}
            height={60}
            class="server-card-backdrop"
          />
        )}

        {/* Server Icon */}
        <div class="server-card-icon">
          {status?.icon ? (
            <img
              src={status.icon}
              width={64}
              height={64}
              alt={`${server.name} icon`}
              class="server-card-icon-image"
            />
          ) : (
            <div class="server-card-icon-fallback">
              {server.name.charAt(0).toUpperCase()}
            </div>
          )}
        </div>

        {/* Details column (title, description, IP, version, player count on left, banner on right) */}
        <div class="server-card-details">
          <div class="server-card-main">
            {/* Header row: title, badges, tags */}
            <div class="server-card-header">
              <div class="server-card-title-group">
                {/* Rank & Votes */}
                {rank !== undefined && (
                  <p class="server-card-rank">
                    <Hash size={10} />
                    {rank}
                  </p>
                )}
                {/* `contents` keeps the h1 out of layout, so the title looks
                    the same as on the list; the Link sets its own size. */}
                {detailPage ? (
                  <h1 class="contents">
                    <ServerTitle
                      server={server}
                      titlePreset={titlePreset}
                      link={false}
                    />
                  </h1>
                ) : (
                  <ServerTitle server={server} titlePreset={titlePreset} link />
                )}
              </div>

              {server.featured && (
                <span class="server-card-sponsored">
                  <Star size={12} class="fill-yellow-400" />
                  Sponsored
                </span>
              )}
              {server.tags && server.tags.length > 0 && (
                <div class="server-card-tags font-mc">
                  <p>{editionLabel}</p>
                  {server.tags.map((tag) => (
                    <Link
                      key={tag}
                      href={`/serverlist/?tag=${encodeURIComponent(tag)}`}
                    >
                      {tag}
                    </Link>
                  ))}
                </div>
              )}
            </div>
            <div class="server-card-media">
              <div class="server-card-description-column">
                {/* Description under title */}
                {preview && <p class="server-card-description">{preview}</p>}
              </div>
              {/* Banner, with the MOTD as fallback when there's none (or it fails to load) */}
              {showBanner ? (
                <div class="server-card-banner">
                  <img
                    ref={bannerRef}
                    src={server.bannerUrl!}
                    alt={`${server.name} banner`}
                    onError$={() => (bannerFailed.value = true)}
                    width={468}
                    height={60}
                    class="server-card-banner-image"
                  />
                </div>
              ) : (
                !detailPage &&
                status?.motd?.raw && (
                  <div class="server-card-motd">
                    <MotdText text={status.motd.raw} class="motd-ingame-text" />
                  </div>
                )
              )}
            </div>
            <ServerMeta
              server={server}
              status={status}
              allTimeVotes={allTimeVotes}
              detailPage={detailPage}
            />
          </div>
        </div>
      </div>
    );
  }
);

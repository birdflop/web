// Shown to whoever manages a listing: a live banner to put on their own site.
import { component$, useSignal } from '@qwik.dev/core';
import { SelectMenu } from '@luminescent/ui-qwik';
import Share2 from 'lucide-icons-qwik/icons/Share2';
import Output from '~/components/Elements/Output';
import {
  BANNER_THEMES,
  bannerEmbeds,
  bannerPath,
  isBannerTheme,
  type BannerTheme,
} from '~/util/serverlist/bannerEmbed';

export default component$<{ serverId: number; name: string }>(
  ({ serverId, name }) => {
    const theme = useSignal<BannerTheme>('dark');
    return (
      <div class="lum-card gap-3">
        <div class="flex items-center justify-between gap-2">
          <h2 class="serverlist-panel-heading">
            <Share2 size={20} />
            Share your server
          </h2>
          <SelectMenu
            id="banner-theme"
            class="lum-btn-p-1 text-sm"
            title="Banner theme"
            value={theme.value}
            onChange$={(e, el) => {
              if (isBannerTheme(el.value)) theme.value = el.value;
            }}
            values={Object.entries(BANNER_THEMES).map(([value, label]) => ({
              name: label,
              value,
            }))}
          />
        </div>
        <p class="text-lum-text-secondary text-sm">
          Put this banner on your website or GitHub. It updates with your player
          count and rank, and links to your vote page. Only people who manage
          this listing can see this panel.
        </p>
        <img
          src={bannerPath(serverId, theme.value)}
          alt={`${name} banner preview`}
          width={468}
          height={60}
          class="h-auto max-w-full"
        />
        {Object.entries(bannerEmbeds(serverId, name, theme.value)).map(
          ([format, code]) => (
            <div key={format} class="flex flex-col gap-1">
              <span class="text-lum-text-secondary text-xs">{format}</span>
              <Output
                compact
                title={`Copy ${format}`}
                value={code}
                class="lum-bg-lum-input-bg/40 hover:lum-bg-lum-input-bg/60 rounded-lum-1 cursor-pointer p-2 text-left font-mono text-xs break-all"
              />
            </div>
          )
        )}
        <p class="text-lum-text-secondary text-xs">
          Some forums don't accept SVG images, so check that the BBCode version
          shows up after you post it.
        </p>
      </div>
    );
  }
);

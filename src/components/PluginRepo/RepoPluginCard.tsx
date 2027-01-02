import { component$ } from '@qwik.dev/core';
import { Link } from '@qwik.dev/router';
import Download from 'lucide-icons-qwik/icons/Download';
import History from 'lucide-icons-qwik/icons/History';
import {
  expectedRange,
  forwardCompatibleBuilds,
  formatCount,
  formatDate,
  pluginGameVersions,
  pluginPlatforms,
  timeAgo,
  versionRange,
} from '~/util/pluginRepo/query';
import {
  CATEGORIES,
  PLATFORMS,
  type RepoPlugin,
} from '~/util/pluginRepo/types';
import PluginIcon from './PluginIcon';

export default component$<{
  plugin: RepoPlugin;
  /** Shown while it's being written, so there's nowhere to link to yet. */
  preview?: boolean;
}>(({ plugin, preview }) => {
  const gameVersions = pluginGameVersions(plugin);
  const expected = expectedRange(forwardCompatibleBuilds(plugin));

  return (
    <article
      class="lum-card lum-grad-bg-lum-card-bg/90 relative flex-row gap-3 p-3"
      style={{ '--lum-border-radius': '1rem' }}
    >
      <PluginIcon name={plugin.name} slug={plugin.slug} size={72} />
      <div class="flex min-w-0 flex-1 flex-col gap-1.5">
        <div class="flex flex-wrap items-baseline gap-x-2">
          <h2 class="min-w-0 truncate text-lg leading-tight font-bold">
            {preview ? (
              plugin.name
            ) : (
              <Link
                href={`/plugins/${plugin.slug}/`}
                class="hover:text-lum-accent after:absolute after:inset-0 after:content-['']"
              >
                {plugin.name}
              </Link>
            )}
          </h2>
          <span class="text-lum-text-secondary text-sm">
            by {plugin.author}
          </span>
        </div>
        <p class="text-lum-text-secondary line-clamp-2 text-sm">
          {plugin.summary}
        </p>
        <div class="mt-auto flex flex-wrap gap-1">
          {plugin.categories.map((c) => (
            <span key={c} class="plugin-chip">
              {CATEGORIES[c]}
            </span>
          ))}
          {pluginPlatforms(plugin).map((p) => (
            <span key={p} class="plugin-chip text-lum-text-secondary">
              {PLATFORMS[p]}
            </span>
          ))}
          {gameVersions.length > 0 && (
            <span class="plugin-chip text-lum-text-secondary font-mono">
              {versionRange(gameVersions)}
            </span>
          )}
          {expected && (
            <span class="plugin-chip text-lum-text-secondary">
              Expected versions <span class="font-mono">{expected}</span>
            </span>
          )}
        </div>
        {/* On phones the counts go under the card's text */}
        {!preview && (
          <div class="flex flex-wrap gap-x-4 gap-y-1 sm:absolute sm:top-3 sm:right-4 sm:flex-col sm:items-end sm:gap-1">
            <span
              class="plugin-stat"
              title={`${plugin.downloads.toLocaleString('en-US')} downloads`}
            >
              <Download size={15} />
              <strong>{formatCount(plugin.downloads)}</strong>
            </span>
            <span
              class="plugin-stat"
              title={`Updated ${formatDate(plugin.updated)}`}
            >
              <History size={15} />
              {timeAgo(plugin.updated)}
            </span>
          </div>
        )}
      </div>
      {/* Keeps the text clear of the counts on wider screens */}
      {!preview && <div class="hidden w-28 shrink-0 sm:block" />}
    </article>
  );
});

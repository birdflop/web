import { component$, Slot, useSignal } from '@qwik.dev/core';
import {
  Link,
  routeLoader$,
  useLocation,
  type DocumentHead,
} from '@qwik.dev/router';
import ArrowLeft from 'lucide-icons-qwik/icons/ArrowLeft';
import BookOpen from 'lucide-icons-qwik/icons/BookOpen';
import Bug from 'lucide-icons-qwik/icons/Bug';
import Calendar from 'lucide-icons-qwik/icons/Calendar';
import Code from 'lucide-icons-qwik/icons/Code';
import Download from 'lucide-icons-qwik/icons/Download';
import History from 'lucide-icons-qwik/icons/History';
import Pencil from 'lucide-icons-qwik/icons/Pencil';
import Scale from 'lucide-icons-qwik/icons/Scale';
import Upload from 'lucide-icons-qwik/icons/Upload';
import User from 'lucide-icons-qwik/icons/User';
import SiDiscord from 'simple-icons-qwik/icons/SiDiscord';
import ChannelBadge from '~/components/PluginRepo/ChannelBadge';
import GetPluginDialog from '~/components/PluginRepo/GetPluginDialog';
import Markdown, { InlineMarkdown } from '~/components/PluginRepo/Markdown';
import PluginIcon from '~/components/PluginRepo/PluginIcon';
import { generateHead } from '~/root';
import { useIsAdmin } from '~/routes/layout';
import { getDB } from '~/util/db';
import { getPlugins } from '~/util/pluginRepo/catalog';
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

const Panel = component$<{ title: string }>(({ title }) => (
  <div class="lum-card gap-2 text-sm">
    <h2 class="font-bold">{title}</h2>
    <Slot />
  </div>
));

const Changelog = component$<{ plugin: RepoPlugin }>(({ plugin }) => (
  <div class="lum-card gap-6">
    {plugin.versions.map((v) => (
      <div key={v.number} class="border-lum-accent/40 border-l-2 pl-4">
        <div class="mb-1 flex flex-wrap items-center gap-2">
          <h2 class="text-lg font-bold">{v.number}</h2>
          <ChannelBadge channel={v.channel} />
          <span class="text-lum-text-secondary text-sm">
            {formatDate(v.published)}
          </span>
        </div>
        <ul class="plugin-markdown">
          {v.changes.map((change) => (
            <li key={change}>
              <InlineMarkdown source={change} />
            </li>
          ))}
        </ul>
      </div>
    ))}
  </div>
));

const Versions = component$<{ plugin: RepoPlugin }>(({ plugin }) => (
  <div class="lum-card overflow-x-auto p-0">
    <table class="w-full text-left text-sm">
      <thead class="text-lum-text-secondary">
        <tr class="border-lum-border/10 border-b">
          {[
            'Version',
            'Minecraft',
            'Platforms',
            'Published',
            'Downloads',
            '',
          ].map((name) => (
            <th key={name} scope="col" class="px-4 py-3 font-semibold">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {plugin.versions.map((v) => (
          <tr
            key={v.number}
            class="border-lum-border/10 border-b last:border-b-0"
          >
            <td class="px-4 py-3">
              <div class="flex items-center gap-2 whitespace-nowrap">
                <strong>{v.number}</strong>
                {v.channel !== 'release' && (
                  <ChannelBadge channel={v.channel} />
                )}
              </div>
            </td>
            <td class="px-4 py-3 font-mono text-xs whitespace-nowrap">
              {versionRange(v.gameVersions)}
            </td>
            <td class="px-4 py-3">
              <div class="flex flex-wrap gap-1">
                {v.platforms.map((p) => (
                  <span key={p} class="plugin-chip">
                    {PLATFORMS[p]}
                  </span>
                ))}
              </div>
            </td>
            <td
              class="px-4 py-3 whitespace-nowrap"
              title={formatDate(v.published)}
            >
              {timeAgo(v.published)}
            </td>
            <td class="px-4 py-3 tabular-nums">
              {v.downloads.toLocaleString('en-US')}
            </td>
            <td class="px-4 py-2 text-right">
              <a
                href={`/plugins/${plugin.slug}/download/${v.id}/`}
                download={v.fileName}
                aria-label={`Download ${v.number}`}
                title={`SHA-512: ${v.sha512}`}
                class="lum-btn lum-btn-p-1"
              >
                <Download size={16} />
              </a>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
));

export const usePlugin = routeLoader$(async ({ params, error }) => {
  const [plugin] = await getPlugins(getDB(), { slug: params.slug });
  if (!plugin) throw error(404, 'Plugin not found');
  return plugin;
});

export default component$(() => {
  const loc = useLocation();
  const dialogRef = useSignal<HTMLDialogElement>();
  const plugin = usePlugin().value;
  const isAdmin = useIsAdmin().value;
  const expected = expectedRange(forwardCompatibleBuilds(plugin));

  const tabs = [
    ['', 'Description'],
    ['changelog', 'Changelog'],
    ['versions', 'Versions'],
  ];
  const asked = loc.url.searchParams.get('tab') ?? '';
  const tab = tabs.some(([value]) => value === asked) ? asked : '';
  const dependencies = [
    ...(plugin.versions[0]?.requires ?? []).map((name) => [name, 'Required']),
    ...(plugin.versions[0]?.optional ?? []).map((name) => [name, 'Optional']),
  ];
  // Elements rather than components: Qwik can draw the label twice, without an
  // icon, when <Icon /> is a different component in each row.
  const links = (
    [
      ['source', 'Source code', <Code key="source" size={16} />],
      ['issues', 'Report a bug', <Bug key="issues" size={16} />],
      ['wiki', 'Wiki', <BookOpen key="wiki" size={16} />],
      [
        'discord',
        'Discord',
        <SiDiscord key="discord" size={16} class="fill-current" />,
      ],
    ] as const
  ).filter(([key]) => plugin.links[key]);

  return (
    <section class="page-container pb-16">
      <Link href="/plugins/" class="serverlist-back-link mb-3">
        <ArrowLeft size={16} />
        All plugins
      </Link>

      <header class="border-lum-border/10 flex flex-wrap items-center gap-4 border-b pb-5">
        <PluginIcon name={plugin.name} slug={plugin.slug} size={96} />
        <div class="min-w-60 flex-1">
          <h1 class="text-2xl font-extrabold">{plugin.name}</h1>
          <p class="text-lum-text-secondary max-w-prose">{plugin.summary}</p>
          <div class="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
            <span class="plugin-stat">
              <Download size={16} />
              <strong>{formatCount(plugin.downloads)}</strong> downloads
            </span>
            {plugin.categories.map((c) => (
              <Link
                key={c}
                href={`/plugins/?category=${c}`}
                class="plugin-chip hover:text-lum-accent"
              >
                {CATEGORIES[c]}
              </Link>
            ))}
          </div>
        </div>
        <div class="flex flex-wrap gap-2">
          <button
            type="button"
            class="lum-btn lum-bg-blue hover:lum-bg-blue/80 font-semibold"
            onClick$={() => dialogRef.value?.showModal()}
          >
            <Download size={20} />
            Download
          </button>
          {isAdmin && (
            <>
              <Link
                href={`/plugins/${plugin.slug}/new-version/`}
                class="lum-btn"
              >
                <Upload size={20} />
                New version
              </Link>
              <Link href={`/plugins/${plugin.slug}/edit/`} class="lum-btn">
                <Pencil size={20} />
                Edit
              </Link>
            </>
          )}
        </div>
      </header>

      <div class="mt-4 grid grid-cols-1 items-start gap-4 md:grid-cols-[minmax(0,1fr)_18rem]">
        <div class="flex min-w-0 flex-col gap-3">
          <nav
            aria-label="Plugin pages"
            class="lum-card flex-row gap-1 self-start p-1 max-sm:w-full max-sm:justify-between max-sm:text-sm"
          >
            {tabs.map(([value, name]) => (
              <Link
                key={value}
                href={`/plugins/${plugin.slug}/${value && `?tab=${value}`}`}
                scroll={false}
                aria-current={tab === value ? 'page' : undefined}
                class="plugin-tab"
              >
                {name}
              </Link>
            ))}
          </nav>
          {tab === '' && (
            <div class="lum-card">
              <Markdown source={plugin.body} />
            </div>
          )}
          {tab === 'changelog' && <Changelog plugin={plugin} />}
          {tab === 'versions' && <Versions plugin={plugin} />}
        </div>

        <aside class="flex flex-col gap-3">
          <Panel title="Works with">
            <div class="flex flex-wrap gap-1">
              {pluginPlatforms(plugin).map((p) => (
                <span key={p} class="plugin-chip">
                  {PLATFORMS[p]}
                </span>
              ))}
            </div>
            <div class="flex flex-wrap gap-1 font-mono">
              {pluginGameVersions(plugin).map((v) => (
                <span key={v} class="plugin-chip">
                  {v}
                </span>
              ))}
            </div>
            {expected && (
              <p>
                Expected versions <span class="font-mono">{expected}</span>
              </p>
            )}
          </Panel>

          {dependencies.length > 0 && (
            <Panel title="Dependencies">
              {dependencies.map(([name, kind]) => (
                <div key={name} class="flex items-center gap-2">
                  <span class="flex-1 font-semibold">{name}</span>
                  <span class="text-lum-text-secondary text-xs">{kind}</span>
                </div>
              ))}
            </Panel>
          )}

          {links.length > 0 && (
            <Panel title="Links">
              {links.map(([key, name, icon]) => (
                <a
                  key={key}
                  href={plugin.links[key]}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  class="hover:text-lum-accent flex items-center gap-2"
                >
                  {icon}
                  {name}
                </a>
              ))}
            </Panel>
          )}

          <Panel title="Details">
            {(
              [
                ['Author', plugin.author, User],
                ['License', plugin.license, Scale],
                ['Published', formatDate(plugin.created), Calendar],
                ['Updated', formatDate(plugin.updated), History],
              ] as const
            ).map(([label, value, Icon]) => (
              <div key={label} class="serverlist-stat-row">
                <span class="serverlist-stat-label">
                  <Icon size={16} />
                  {label}
                </span>
                <span class="truncate font-semibold">{value}</span>
              </div>
            ))}
          </Panel>
        </aside>
      </div>

      <GetPluginDialog
        key={plugin.slug}
        plugin={plugin}
        dialogRef={dialogRef}
      />
    </section>
  );
});

export const head: DocumentHead = (props) => {
  const plugin = props.resolveValue(usePlugin);
  const made = generateHead({
    title: `${plugin.name} - Minecraft Plugin - Birdflop`,
    description: plugin.summary,
  });
  return typeof made === 'function' ? made(props) : made;
};

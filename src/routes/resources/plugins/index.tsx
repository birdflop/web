import {
  component$,
  createContextId,
  Fragment,
  isBrowser,
  useComputed$,
  useContext,
  useContextProvider,
  useSignal,
  useStore,
  useTask$,
  useVisibleTask$,
} from '@qwik.dev/core';
import { inlineTranslate } from 'qwik-speak';
import { Notification, NotificationContext } from '~/util/Notification';
import Blocks from 'lucide-icons-qwik/icons/Blocks';
import Check from 'lucide-icons-qwik/icons/Check';
import Copy from 'lucide-icons-qwik/icons/Copy';
import Download from 'lucide-icons-qwik/icons/Download';
import Ellipsis from 'lucide-icons-qwik/icons/Ellipsis';
import Filter from 'lucide-icons-qwik/icons/Filter';
import Loader2 from 'lucide-icons-qwik/icons/Loader2';
import Plus from 'lucide-icons-qwik/icons/Plus';
import RefreshCw from 'lucide-icons-qwik/icons/RefreshCw';
import Trash from 'lucide-icons-qwik/icons/Trash';
import X from 'lucide-icons-qwik/icons/X';
import { defaultDescription, generateHead } from '~/root';
import { SelectMenu, Tabs } from '@luminescent/ui-qwik';
import PluginCard from '~/components/plugins/PluginCard';
import AddPluginDialog from '~/components/plugins/AddPluginDialog';
import AddMiscDialog from '~/components/plugins/AddMiscDialog';
import AddBulkPlugins from '~/components/plugins/AddBulkPlugins';
import { deepTrack } from '~/util/track';
import { softwareOptions } from '~/util/flags';
import SiModrinth from 'simple-icons-qwik/icons/SiModrinth';
import SiSpigotmc from 'simple-icons-qwik/icons/SiSpigotmc';
import {
  getPlugin,
  PluginSource,
  PluginType,
} from '~/util/plugins/ServerPlugin';
import { downloadSpigotPlugin } from '~/util/plugins/SpigotPlugin';
import Globe from 'lucide-icons-qwik/icons/Globe';
import { useSession } from '~/routes/plugin@auth';
import { setUserData } from '~/util/dataUtils';
import { updateServerListData } from '~/util/serverlist/actions';
// updateServerListData is only called after the `!isBrowser` guard in the
// persistence task, so the server build strips that call and the named import
// with it. server$ functions are resolved from a registry that fills as their
// module loads, so without this side-effect import the POST fails with Q6
// unless some other page already loaded the actions module.
import '~/util/serverlist/actions';
import type {
  PluginsStoreType,
  ServersType,
  ServerType,
} from '~/util/plugins/types';
import { routeLoader$ } from '@qwik.dev/router';
import { getDB, servers } from '~/util/db';
import { asc } from 'drizzle-orm';
import { sessionUserId } from '~/util/serverlist/access';
import { managedBy } from '~/util/serverlist/queries';
import { getStoredStatus } from '~/util/serverlist/status';

const debug = false;

// plugins currently being fetched (or that failed to fetch) by the page's
// fetch task, keyed by server name + plugin; only used in the browser
const pendingPluginFetches = new Set<string>();

// What each server list server looked like when it was last loaded or saved, by
// id; only used in the browser. Its other managers may be changing it too, so
// a server is only saved when it was changed here.
const savedServers = new Map<number, string>();

type ResolvedPluginType = {
  type: PluginSource;
  plugin?: PluginType;
  plugins?: PluginType[];
};

const serverDefaults: ServerType = {
  software: 'paper',
  plugins: {},
};

function pickDefaultOpenServer(
  servers: PluginsStoreType['servers'],
  preferred?: string
): string | undefined {
  if (preferred && servers[preferred]) return preferred;
  return Object.keys(servers)[0];
}

function mapPluginsForExport(plugins: { [id: string]: PluginType }): {
  [id: string]: PluginType;
} {
  const mapped: { [id: string]: PluginType } = {};
  Object.keys(plugins).forEach((id) => {
    const plugin = plugins[id];
    const version = plugin.currentVersion;
    mapped[id] = {
      id: plugin.id,
      type: plugin.type,
      // misc plugins can't be looked up again, so keep what the user typed
      ...(plugin.type === 'misc' && { name: plugin.name, url: plugin.url }),
      // Copy to a plain object: a version picked in AddPluginDialog is still a
      // proxy of that dialog's store, and sending it to a server$ drags the
      // dialog's subscribers (its useComputed$) along, which fails with Q6.
      currentVersion: version && {
        id: version.id,
        name: version.name,
        releaseDate: version.releaseDate,
      },
    };
  });
  return mapped;
}

/** The part of a server list server that this page may change. */
function serverListData(server: ServerType) {
  return {
    plugins: mapPluginsForExport(server.plugins),
    software: server.software,
  };
}

const pluginSourcesDescriptions = {
  modrinth: `Newer plugin platform that's gaining popularity. Many plugins are primarily releasing on Modrinth now, so check here first when adding a plugin.`,
  spigot: `Most popular plugin platform. Many plugins are moving to Modrinth, use this if the plugin isn't on Modrinth yet.`,
  // curseforge: 'SiCurseforge',
  // hangar: 'SiHangar',
  // github: `For plugins that release on GitHub without using a plugin platform. Search by plugin name or paste the GitHub link of the plugin.`,
  misc: `For plugins that aren't on the above platforms, you can manually check for updates in one place.`,
};

const pluginSources = [
  { name: 'Modrinth', value: 'modrinth' },
  { name: 'SpigotMC', value: 'spigot' },
  //{ name: 'CurseForge', value: 'curseforge' },
  //{ name: 'Hangar', value: 'hangar' },
  //{ name: 'GitHub', value: 'github' },
  { name: 'Misc', value: 'misc' },
];

const pluginSourcesIcons = {
  modrinth: SiModrinth,
  spigot: SiSpigotmc,
  // curseforge: SiCurseforge,
  // hangar: SiHangar,
  // github: SiGithub,
  misc: Ellipsis,
};

export const useUserServers = routeLoader$(async (event) => {
  const userId = sessionUserId(event);
  if (!userId) return { serverListServers: {}, errors: [] };
  const db = getDB();

  const userServers = await db
    .select({
      id: servers.id,
      name: servers.name,
      slug: servers.slug,
      plugins: servers.plugins,
      software: servers.software,
    })
    .from(servers)
    .where(managedBy(db, userId))
    .orderBy(asc(servers.id))
    .all();

  // Tab icons come from the cron-refreshed status table: pinging every
  // server live here would add up to the ping timeout to each page load.
  const statuses = await getStoredStatus(
    db,
    userServers.map((server) => server.id)
  );

  return {
    serverListServers: userServers.reduce((acc: ServersType, server) => {
      // Tabs are keyed by name, and two servers can share one.
      const name = acc[server.name]
        ? `${server.name} (${server.slug})`
        : server.name;
      acc[name] = {
        software: server.software,
        plugins: server.plugins ?? {},
        id: server.id,
        slug: server.slug,
        icon: statuses[server.id]?.icon ?? undefined,
      };
      return acc;
    }, {}),
  };
});

export const resolvedPluginContext =
  createContextId<ResolvedPluginType>('resolve-plugin');
export default component$(() => {
  const t = inlineTranslate();
  const session = useSession();

  const notifications = useContext(NotificationContext);
  const modalRef = useSignal<HTMLDialogElement>();

  const isLoading = useSignal([] as string[]);

  // spigot only allows 10 downloads per minute
  const spigotRateLimit = useStore({
    downloadCount: 0,
    resetTime: 0,
  });

  const resolvedPlugin = useStore<ResolvedPluginType>(
    {
      type: 'modrinth',
    },
    { deep: true }
  );
  useContextProvider(resolvedPluginContext, resolvedPlugin);

  const userServersValue = useUserServers().value;
  const { serverListServers: userServers } = userServersValue;

  const dbPlugins = session.value?.user?.plugins;

  const pluginsStore = useStore<PluginsStoreType>(
    {
      servers: {
        ...dbPlugins?.servers,
        ...userServers,
      },
      openServer: dbPlugins?.openServer,
    },
    { deep: true }
  );

  const CurrentServer = pluginsStore.openServer
    ? pluginsStore.servers[pluginsStore.openServer]
    : undefined;
  const CurrentSoftware = softwareOptions[CurrentServer?.software || 'paper'];

  // oxlint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(() => {
    // nothing has been changed yet at this point
    for (const server of Object.values(pluginsStore.servers)) {
      if (server.id)
        savedServers.set(server.id, JSON.stringify(serverListData(server)));
    }

    // logged-in users may still have data saved from before they logged in,
    // which gets merged into the store and then moved over to the database below
    const pluginsData = localStorage.getItem('plugins');
    if (!pluginsData) return;

    let savedPluginsStore: PluginsStoreType;
    try {
      savedPluginsStore = JSON.parse(pluginsData) as PluginsStoreType;
    } catch (e) {
      const notification = new Notification()
        .setTitle('Error loading plugins')
        .setDescription(
          `There was an error loading your saved plugins: ${e instanceof Error ? e.message : String(e)}.`
        )
        .setBgColor('lum-grad-bg-red/50');
      notifications.push(notification.toJSON());
      return;
    }
    // have current pluginsStore take precedence over savedPluginsStore, so that any new servers added since last save are not lost
    pluginsStore.servers = {
      ...savedPluginsStore.servers,
      ...pluginsStore.servers,
    };
    pluginsStore.openServer = pickDefaultOpenServer(
      pluginsStore.servers,
      savedPluginsStore.openServer
    );
    pluginsStore.filter = savedPluginsStore.filter;

    // The mutations above retrigger the persistence task below, which writes the
    // merged store to the right place per server. Saving savedPluginsStore here
    // too would race that write and clobber servers only present in the DB.
    if (session.value?.user?.id) localStorage.removeItem('plugins');
  });

  useTask$(({ track }) => {
    track(() => pluginsStore.openServer);
    track(() => Object.keys(pluginsStore.servers).length);
    if (
      !pluginsStore.openServer ||
      !pluginsStore.servers[pluginsStore.openServer]
    )
      pluginsStore.openServer = pickDefaultOpenServer(pluginsStore.servers);
  });

  // Fetch plugin details in the browser only: on SSR this would block the
  // page on every plugin's API calls. A visible task (instead of useTask$) is
  // needed so it also runs on load when nothing in the store changes.
  // oxlint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(async ({ track }) => {
    deepTrack(track, pluginsStore);

    const serverName = pluginsStore.openServer;
    const currentServer = serverName
      ? pluginsStore.servers[serverName]
      : undefined;
    if (!serverName || !currentServer) return;

    // check if any plugins are not fetched, and fetch them if so. Every
    // fetched plugin retriggers this task, so mark them all up front to keep
    // the reruns from fetching the same plugins again.
    const toFetch = Object.values(currentServer.plugins).filter((plugin) => {
      const key = `${serverName}:${plugin.type}:${plugin.id}`;
      if (
        plugin.versions ||
        plugin.type === 'misc' ||
        pendingPluginFetches.has(key)
      )
        return false;
      pendingPluginFetches.add(key);
      return true;
    });

    for (const plugin of toFetch) {
      try {
        Object.assign(plugin, (await getPlugin(plugin).fetch()).toJSON());
      } catch (e) {
        // left in pendingPluginFetches so a failing plugin isn't retried on
        // every store change; the per-plugin refresh button retries it
        console.error('Error fetching plugin', plugin.id, e);
        const notification = new Notification()
          .setTitle('Error fetching plugin')
          .setDescription(
            `Could not load ${plugin.name ?? plugin.id}: ${e instanceof Error ? e.message : String(e)}`
          )
          .setBgColor('lum-grad-bg-red/50');
        notifications.push(notification.toJSON());
      }
    }
    for (const plugin of toFetch) {
      if (plugin.versions)
        pendingPluginFetches.delete(
          `${serverName}:${plugin.type}:${plugin.id}`
        );
    }
  });

  useTask$(({ track, cleanup }) => {
    deepTrack(track, pluginsStore);

    // Persist only from the browser: on SSR this task fires on every page load,
    // which would re-save the store before the user has changed anything.
    if (!isBrowser) return;

    const persist = async () => {
      try {
        const exportedServers: PluginsStoreType['servers'] = {};
        Object.keys(pluginsStore.servers).forEach((name) => {
          exportedServers[name] = {
            ...pluginsStore.servers[name],
            plugins: mapPluginsForExport(pluginsStore.servers[name].plugins),
          };
        });

        const exportedPluginsStore: PluginsStoreType = {
          servers: exportedServers,
          openServer: pluginsStore.openServer,
          filter: pluginsStore.filter,
        };
        // servers linked to a serverlist id persist to their listing's own
        // row instead of the user's plugins blob, so they don't get duplicated
        const serversWithoutId: PluginsStoreType['servers'] = {};
        const serversWithId: PluginsStoreType['servers'] = {};
        Object.keys(exportedServers).forEach((name) => {
          if (exportedServers[name].id) {
            serversWithId[name] = exportedServers[name];
          } else {
            serversWithoutId[name] = exportedServers[name];
          }
        });

        if (session.value?.user?.id) {
          // persist to the database for logged in users for the servers that don't have an id
          await setUserData({
            plugins: {
              ...exportedPluginsStore,
              servers: serversWithoutId,
            },
          });

          // persist id-linked servers to their own serverlist row
          await Promise.all(
            Object.values(serversWithId).map(async (server) => {
              const id = server.id!;
              const data = serverListData(server);
              const json = JSON.stringify(data);
              if (savedServers.get(id) === json) return;
              const result = await updateServerListData(id, data);
              if (!result.success) throw new Error(result.error);
              savedServers.set(id, json);
            })
          );
          return;
        }

        // persist to localStorage for non-logged in users
        // sometimes when a user is logged out, data can be saved in memory and then saved here, so make sure to save servers without id
        localStorage.setItem(
          'plugins',
          JSON.stringify({
            ...exportedPluginsStore,
            servers: serversWithoutId,
          })
        );
      } catch (e) {
        const notification = new Notification()
          .setTitle('Error saving plugins')
          .setDescription(
            `There was an error saving your plugins: ${e instanceof Error ? e.message : String(e)}.`
          )
          .setBgColor('lum-grad-bg-red/50');
        notifications.push(notification.toJSON());
      }
    };
    // Debounce so bursts of changes (fetching plugins, "mark all updated", ...)
    // collapse into a single save instead of one round trip per mutation.
    const timeout = setTimeout(() => void persist(), 1000);
    cleanup(() => clearTimeout(timeout));
  });

  const outdatedPlugins = useComputed$(() => {
    if (!pluginsStore.openServer || !CurrentServer?.plugins) return;
    return Object.values(CurrentServer.plugins).filter((plugin) => {
      const updateAvailable =
        plugin.latestVersion?.releaseDate !== undefined &&
        plugin.currentVersion?.releaseDate !== undefined &&
        new Date(plugin.latestVersion.releaseDate).getTime() >
          new Date(plugin.currentVersion.releaseDate).getTime();
      return updateAvailable && plugin.file?.url;
    }).length;
  });

  return (
    <section class="page-container">
      <h1 class="page-title">
        <Blocks size={32} />
        {t('nav.resources.plugins.title@@Plugin Updates')}
        <span class="lum-grad-bg-blue/50 rounded-lum-1 px-2 py-1 text-xs">
          {t('nav.experimental@@experimental')}
        </span>
      </h1>
      <p class="page-intro">
        {t(
          'nav.resources.plugins.description@@Keep track of plugin updates without checking every plugin page for updates.'
        )}
        Warning: this tool is in an alpha state and may have bugs that cause it
        to not detect updates correctly, or in rare cases mark up to date
        plugins as out of date. Always double check for updates manually before
        updating your plugins, and report any bugs you find to help improve the
        tool.
      </p>

      <Tabs
        id="plugin-servers"
        values={Object.entries(pluginsStore.servers).map(([k, v]) => ({
          name: k,
          value: k,
          permanent: !!v.id,
        }))}
        value={
          pluginsStore.openServer
            ? { name: pluginsStore.openServer, value: pluginsStore.openServer }
            : undefined
        }
        onDelete$={(serverName) => {
          delete pluginsStore.servers[serverName.value];
          if (pluginsStore.openServer === serverName.value) {
            pluginsStore.openServer = pickDefaultOpenServer(
              pluginsStore.servers
            );
          }
        }}
        onClick$={(serverName) => {
          pluginsStore.openServer = serverName.value;
        }}
        onPlus$={() => {
          const serverName = prompt('Enter server name')?.trim();
          if (serverName && serverName.toLowerCase() !== 'undefined') {
            if (pluginsStore.servers[serverName]) {
              alert('A server with that name already exists.');
              return;
            }
            pluginsStore.servers[serverName] = { ...serverDefaults };
            pluginsStore.openServer = serverName;
          }
        }}
      >
        {Object.entries(pluginsStore.servers).map(([k, V], i) =>
          V.icon ? (
            <img
              q:slot={`before-${k}`}
              key={i}
              width={16}
              height={16}
              src={V.icon}
              alt={`${k} icon`}
              class="rounded-lum-1 shrink-0"
            />
          ) : (
            <Globe q:slot={`before-${k}`} key={i} size={14} class="shrink-0" />
          )
        )}
      </Tabs>
      {Object.keys(pluginsStore.servers).length < 1 && (
        <p class="text-lum-text-secondary mx-2 text-sm">
          {t(
            'nav.resources.plugins.noServers@@No servers added yet. Get started by adding a server and some plugins!'
          )}
        </p>
      )}

      {pluginsStore.openServer && CurrentServer?.plugins && (
        <>
          <div class="lum-card lum-grad-bg-lum-card-bg mt-4 gap-1 p-1">
            <div class="flex items-center gap-1">
              <button
                id="add-plugin"
                class="lum-btn lum-btn-p-1 lum-bg-transparent rounded-lum-1"
                onClick$={() => {
                  modalRef.value?.showModal();
                }}
              >
                <Plus size={16} />
                Add plugin
              </button>

              <button
                class="lum-btn lum-bg-transparent rounded-lum-1 p-2"
                onClick$={() => {
                  const newName = prompt(
                    'Enter new server name',
                    pluginsStore.openServer ?? ''
                  )?.trim();
                  if (
                    newName &&
                    newName.toLowerCase() !== 'undefined' &&
                    newName !== pluginsStore.openServer &&
                    pluginsStore.openServer
                  ) {
                    if (pluginsStore.servers[newName]) {
                      alert('A server with that name already exists.');
                      return;
                    }
                    pluginsStore.servers[newName] = JSON.parse(
                      JSON.stringify(CurrentServer)
                    ) as ServerType;
                    pluginsStore.openServer = newName;
                  }
                }}
                title="Duplicate server"
              >
                <Copy size={16} />
              </button>

              <SelectMenu
                id="software"
                onChange$={(e, el) => {
                  pluginsStore.servers[pluginsStore.openServer!].software =
                    el.value as keyof typeof softwareOptions;
                }}
                values={Object.entries(softwareOptions).map(
                  ([key, option]) => ({
                    name: option.name,
                    value: key,
                  })
                )}
                value={CurrentServer?.software}
                class="lum-bg-transparent lum-btn-p-1 rounded-lum-1"
              >
                {Object.entries(softwareOptions).map(([key, Option]) => (
                  <Option.icon key={key} size={20} q:slot={`before-${key}`} />
                ))}
                <CurrentSoftware.icon size={20} q:slot="dropdown-before" />
              </SelectMenu>

              <button
                class="lum-btn lum-btn-p-1 rounded-lum-1 flex cursor-pointer items-center justify-center gap-2 border-none transition-all duration-300"
                onClick$={() => {
                  if (!CurrentServer) return;
                  const exportedPlugins = mapPluginsForExport(
                    CurrentServer.plugins
                  );
                  navigator.clipboard
                    .writeText(JSON.stringify(exportedPlugins))
                    .then(() => {
                      const notification = new Notification()
                        .setTitle('Copied plugins to clipboard')
                        .setDescription(
                          'The plugins have been copied to your clipboard.'
                        )
                        .setBgColor('lum-grad-bg-green/50');
                      notifications.push(notification.toJSON());
                    })
                    .catch((err) => {
                      console.error(
                        'Failed to copy plugins to clipboard:',
                        err
                      );
                      const notification = new Notification();
                      notification
                        .setTitle('Failed to copy plugins to clipboard')
                        .setDescription(
                          err instanceof Error ? err.message : String(err)
                        )
                        .setBgColor('lum-grad-bg-red/50')
                        .setPersist(true);
                      notifications.push(notification.toJSON());
                    });
                }}
                title="Export server plugins as JSON"
              >
                <Copy size={16} /> Export (Keep this safe)
              </button>

              <input
                class="lum-input lum-input-p-1 rounded-lum-1 lum-bg-transparent flex-1"
                id="import"
                name="import"
                placeholder={`${t('plugins.import@@Import')} - ${t('plugins.pasteHere@@Paste here')}`}
                onInput$={async (e, el) => {
                  try {
                    const importJSON = JSON.parse(el.value) as Record<
                      string,
                      PluginType
                    >;
                    await Promise.all(
                      Object.values(importJSON).map(async (plugin) => {
                        if (!plugin.id || !plugin.type) {
                          throw new Error(
                            `Invalid plugin data: ${JSON.stringify(plugin)}`
                          );
                        }
                        // toJSON so the store holds a plain object: Qwik only
                        // proxies plain objects, so mutations on a class
                        // instance wouldn't be reactive or persisted
                        const fetchedPlugin = (
                          await getPlugin(plugin).fetch()
                        ).toJSON();
                        pluginsStore.servers[pluginsStore.openServer!].plugins[
                          fetchedPlugin.id
                        ] = fetchedPlugin;
                      })
                    );
                    el.value = '';
                    const notification = new Notification()
                      .setTitle('Plugins imported successfully')
                      .setDescription(
                        'The plugins have been imported successfully.'
                      )
                      .setBgColor('lum-grad-bg-green/50');
                    notifications.push(notification.toJSON());
                  } catch (err) {
                    console.error('Failed to parse imported plugins:', err);
                    const notification = new Notification()
                      .setTitle('Failed to parse imported plugins')
                      .setDescription(
                        `An error occurred while parsing imported plugins. ${err instanceof Error ? err.message : String(err)}`
                      )
                      .setBgColor('lum-grad-bg-red/50');
                    notifications.push(notification.toJSON());
                  }
                }}
              />
              <SelectMenu
                id="filter"
                onChange$={(e, el) => {
                  pluginsStore.filter =
                    el.value === 'all'
                      ? undefined
                      : (el.value as 'outdated' | PluginSource);
                }}
                values={[
                  { name: 'All', value: 'all' },
                  { name: 'Outdated', value: 'outdated' },
                  ...pluginSources,
                ]}
                value={pluginsStore.filter ?? 'all'}
                customDropdownButton
                class="lum-bg-transparent lum-btn-p-1 rounded-lum-1"
              >
                <Fragment q:slot="dropdown">
                  <Filter size={16} />
                  Filter
                </Fragment>
              </SelectMenu>
            </div>

            {Object.keys(CurrentServer.plugins).length > 0 && (
              <div class="mx-auto flex items-center gap-1">
                {debug && (
                  <button
                    class="lum-btn lum-btn-p-1 lum-bg-transparent rounded-lum-1"
                    onClick$={() => {
                      const plugins =
                        pluginsStore.servers[pluginsStore.openServer!].plugins;
                      Object.values(plugins).forEach((plugin) => {
                        plugin.currentVersion = {
                          id: 'outdated',
                          name: 'Outdated',
                          releaseDate: new Date(0),
                        };
                      });
                    }}
                  >
                    <X size={16} />
                    Mark all out of date
                  </button>
                )}
                <button
                  class="lum-btn lum-btn-p-1 lum-bg-transparent rounded-lum-1"
                  onClick$={() => {
                    const plugins =
                      pluginsStore.servers[pluginsStore.openServer!].plugins;
                    Object.values(plugins).forEach((plugin) => {
                      if (plugin.latestVersion)
                        plugin.currentVersion = plugin.latestVersion;
                      plugin.updateDate = new Date();
                    });
                  }}
                >
                  <Check size={16} />
                  Mark all updated
                </button>
                <button
                  id="check-plugin-updates"
                  class="lum-btn lum-btn-p-1 lum-bg-transparent rounded-lum-1"
                  onClick$={async () => {
                    const plugins =
                      pluginsStore.servers[pluginsStore.openServer!].plugins;
                    for (const pluginId in plugins) {
                      const plugin = plugins[pluginId];
                      // misc plugins have no source to check against
                      if (plugin.type === 'misc') continue;
                      Object.assign(
                        plugin,
                        await getPlugin(plugin).fetchVersions()
                      );
                    }
                  }}
                >
                  <RefreshCw size={16} />
                  Check all for updates
                </button>

                {!!outdatedPlugins.value && (
                  <button
                    class="lum-btn lum-btn-p-1 lum-bg-transparent rounded-lum-1 group"
                    onClick$={async () => {
                      isLoading.value = [...isLoading.value, 'downloadAll'];

                      const plugins =
                        pluginsStore.servers[pluginsStore.openServer!].plugins;
                      for (const pluginId in plugins) {
                        const plugin = plugins[pluginId];
                        const updateAvailable =
                          plugin.latestVersion?.releaseDate !== undefined &&
                          plugin.currentVersion?.releaseDate !== undefined &&
                          new Date(plugin.latestVersion.releaseDate).getTime() >
                            new Date(
                              plugin.currentVersion.releaseDate
                            ).getTime();

                        if (!updateAvailable || !plugin.file?.url) continue;

                        if (plugin.type === 'spigot')
                          await downloadSpigotPlugin(plugin, spigotRateLimit);
                        else window.open(plugin.file.url, '_blank');

                        plugin.currentVersion = plugin.latestVersion;
                      }

                      isLoading.value = isLoading.value.filter(
                        (item) => item !== 'downloadAll'
                      );
                    }}
                    disabled={isLoading.value.includes('downloadAll')}
                  >
                    <Download size={16} />
                    Download all out of date ({outdatedPlugins.value})
                    {outdatedPlugins.value > 10 && (
                      <span class="lum-card pointer-events-none absolute bottom-full left-0 mb-2 w-full p-2 text-xs opacity-0 transition-opacity group-hover:opacity-100">
                        Spigot limits downloads to 10 per minute, so some of
                        these may not open immediately.
                      </span>
                    )}
                    {isLoading.value.includes('downloadAll') && (
                      <Loader2 size={16} class="animate-spin" />
                    )}
                  </button>
                )}
              </div>
            )}
          </div>
          <div class="my-4 grid gap-2">
            {Object.values(CurrentServer.plugins).map((plugin) => {
              const updateAvailable =
                plugin.latestVersion?.releaseDate !== undefined &&
                plugin.currentVersion?.releaseDate !== undefined &&
                new Date(plugin.latestVersion.releaseDate).getTime() >
                  new Date(plugin.currentVersion.releaseDate).getTime();

              if (pluginsStore.filter === 'outdated' && !updateAvailable)
                return null;
              if (
                pluginsStore.filter &&
                pluginsStore.filter !== 'outdated' &&
                plugin.type !== pluginsStore.filter
              )
                return null;

              return (
                <PluginCard
                  key={plugin.id}
                  plugin={plugin}
                  updateAvailable={updateAvailable}
                  spigotRateLimit={spigotRateLimit}
                >
                  <button
                    class="lum-btn rounded-lum-2 lum-bg-transparent p-2 text-sm"
                    q:slot="extra-actions"
                    onClick$={async () => {
                      try {
                        pluginsStore.servers[pluginsStore.openServer!].plugins[
                          plugin.id
                        ] = (await getPlugin(plugin).fetch()).toJSON();
                      } catch (error) {
                        console.error('Error fetching plugin versions:', error);
                        const notification = new Notification()
                          .setTitle('Error fetching plugin versions')
                          .setDescription(
                            `An error occurred while fetching plugin versions. ${error instanceof Error ? error.message : String(error)}`
                          )
                          .setBgColor('lum-grad-bg-red/50');
                        notifications.push(notification.toJSON());
                      }
                    }}
                  >
                    <RefreshCw size={16} />
                  </button>
                  <button
                    class="lum-btn rounded-lum-2 lum-bg-transparent hover:lum-bg-red p-2"
                    q:slot="extra-actions"
                    onClick$={() => {
                      delete pluginsStore.servers[pluginsStore.openServer!]
                        .plugins[plugin.id];
                    }}
                  >
                    <Trash size={16} />
                  </button>
                </PluginCard>
              );
            })}
          </div>
        </>
      )}

      <dialog
        ref={modalRef}
        class="text-lum-text lum-card lum-grad-bg-lum-card-bg/50 open:animate-in open:fade-in open:slide-in-from-top-8 animate-out fade-out slide-in-from-top-8 m-auto hidden min-w-1/4 overflow-visible drop-shadow-2xl backdrop-blur-xl duration-300 open:flex open:duration-300"
      >
        <div class="flex flex-col">
          <div class="border-lum-border/10 mb-4 flex flex-wrap items-center gap-2 border-b pb-4">
            <h3 class="flex items-center gap-2 text-2xl font-bold">
              <Blocks size={28} />
              Add a plugin from
            </h3>
            <SelectMenu
              id="add-plugin-type"
              aria-label="Plugin source"
              class="text-lg font-bold"
              panelProps={{ class: 'max-w-sm text-base font-normal' }}
              onChange$={(e, el) => {
                resolvedPlugin.type = el.value as PluginSource;
                resolvedPlugin.plugin = undefined;
              }}
              values={pluginSources}
            >
              {Object.entries(pluginSourcesIcons).map(([key, Icon]) => (
                <Icon
                  key={key}
                  size={20}
                  q:slot={`before-${key}`}
                  class="fill-current"
                />
              ))}
              {Object.entries(pluginSourcesDescriptions).map(
                ([key, description]) => (
                  <span key={key} class="text-sm" q:slot={`after-${key}`}>
                    <br />
                    {description}
                  </span>
                )
              )}
              {(() => {
                const Icon = pluginSourcesIcons[resolvedPlugin.type];
                return (
                  <Icon
                    size={20}
                    q:slot="dropdown-before"
                    class="fill-current"
                  />
                );
              })()}
            </SelectMenu>
            <button
              class="lum-btn lum-bg-transparent rounded-lum-1 ml-auto p-2"
              onClick$={() => {
                modalRef.value?.close();
              }}
            >
              <X size={20} />
            </button>
            {isLoading.value.includes('add-plugin') && (
              <Loader2 size={16} class="animate-spin" />
            )}
          </div>

          {resolvedPlugin.type !== 'misc' && (
            <AddPluginDialog
              type={resolvedPlugin.type}
              currentServer={CurrentServer}
            />
          )}
          {/*resolvedPlugin.type === 'github' && <AddGitHubDialog />*/}
          {resolvedPlugin.type === 'misc' && <AddMiscDialog />}

          {resolvedPlugin.plugin && (
            <>
              <hr />
              <PluginCard
                plugin={resolvedPlugin.plugin}
                spigotRateLimit={spigotRateLimit}
              />
            </>
          )}

          {(resolvedPlugin.type === 'misc' ||
            resolvedPlugin.plugin?.currentVersion) && (
            <div class="border-lum-border/10 animate-in fade-in slide-in-from-top-8 mt-4 flex justify-end gap-1 border-t pt-4 transition-all duration-300">
              <button
                class="lum-btn lum-bg-green/50 hover:lum-bg-green disabled:cursor-not-allowed disabled:bg-gray-600"
                onClick$={() => {
                  if (!resolvedPlugin.plugin) return;

                  pluginsStore.servers[pluginsStore.openServer!].plugins[
                    resolvedPlugin.plugin.id
                  ] = resolvedPlugin.plugin;
                  resolvedPlugin.plugin = undefined;
                  modalRef.value?.close();
                }}
              >
                <Plus size={20} /> Add
              </button>
            </div>
          )}

          {resolvedPlugin.type !== 'misc' && (
            <AddBulkPlugins currentServer={CurrentServer} />
          )}
        </div>
      </dialog>
    </section>
  );
});

export const head = generateHead({
  title: 'Plugin Updates - Birdflop',
  description:
    'Keep track of plugin updates without checking every plugin page for updates. ' +
    defaultDescription,
});

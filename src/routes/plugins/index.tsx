import { $, component$, useSignal } from '@qwik.dev/core';
import {
  Link,
  routeLoader$,
  useNavigate,
  type DocumentHead,
} from '@qwik.dev/router';
import { SelectMenu } from '@luminescent/ui-qwik';
import Blocks from 'lucide-icons-qwik/icons/Blocks';
import Frown from 'lucide-icons-qwik/icons/Frown';
import ListFilter from 'lucide-icons-qwik/icons/ListFilter';
import Search from 'lucide-icons-qwik/icons/Search';
import Upload from 'lucide-icons-qwik/icons/Upload';
import X from 'lucide-icons-qwik/icons/X';
import Pagination from '~/components/Elements/Pagination';
import Filters from '~/components/PluginRepo/Filters';
import RepoPluginCard from '~/components/PluginRepo/RepoPluginCard';
import { generateHead } from '~/root';
import { useIsAdmin } from '~/routes/layout';
import {
  parsePluginQuery,
  PER_PAGE_OPTIONS,
  queryPlugins,
  SORTS,
} from '~/util/pluginRepo/query';
import { getPlugins } from '~/util/pluginRepo/catalog';
import { getDB } from '~/util/db';

export const usePlugins = routeLoader$(async ({ url }) => {
  const query = parsePluginQuery(url.searchParams);
  const { rows, ...result } = queryPlugins(await getPlugins(getDB()), query);
  return {
    query,
    ...result,
    // The list doesn't show descriptions, which can be long.
    rows: rows.map((plugin) => ({ ...plugin, body: '' })),
  };
});

export default component$(() => {
  const nav = useNavigate();
  const isAdmin = useIsAdmin().value;
  const searchTimeout = useSignal<number>();
  const showFilters = useSignal(false);

  const result = usePlugins().value;
  const { query } = result;
  const active =
    query.versions.length +
    query.platforms.length +
    query.categories.length +
    (query.openSource ? 1 : 0);

  const updateURL = $((updates: Record<string, string | number | boolean>) => {
    const url = new URL(window.location.href);
    // Any other change starts again from the first page.
    url.searchParams.delete('page');
    for (const [key, value] of Object.entries(updates)) {
      if (value === '' || value === false || (key === 'page' && value === 1))
        url.searchParams.delete(key);
      else url.searchParams.set(key, String(value));
    }
    void nav(url.pathname + url.search, { scroll: 'page' in updates });
  });

  const debouncedSearch = $((value: string) => {
    clearTimeout(searchTimeout.value);
    searchTimeout.value = window.setTimeout(
      () => void updateURL({ search: value }),
      250
    );
  });

  return (
    <section class="page-container pb-16">
      <h1 class="page-title mb-4 flex-wrap">
        <span class="flex grow items-center gap-3">
          <Blocks size={32} />
          Plugins
        </span>
        {isAdmin && (
          <Link
            href="/plugins/submit/"
            class="lum-btn lum-bg-blue hover:lum-bg-blue/80 text-base font-normal"
          >
            <Upload size={20} />
            Publish a plugin
          </Link>
        )}
      </h1>

      <div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-[17rem_minmax(0,1fr)]">
        <aside
          class={{
            'lg:sticky lg:top-20 lg:block': true,
            'hidden lg:block': !showFilters.value,
            'max-lg:order-2': true,
          }}
        >
          <Filters query={query} updateURL={updateURL} />
        </aside>

        {/* `contents` on small screens lets the open filters sit between the
            search bar and the results. */}
        <div class="max-lg:contents">
          <div class="serverlist-filters mt-0! max-lg:order-1">
            <div class="serverlist-search">
              <Search size={20} class="mx-2 shrink-0" />
              <input
                type="search"
                aria-label="Search plugins"
                class="lum-input rounded-lum-1 min-w-0 flex-1"
                placeholder="Search plugins..."
                value={query.search}
                onInput$={(e, el) => debouncedSearch(el.value)}
              />
            </div>
            <div class="serverlist-filter-group">
              <button
                type="button"
                class="lum-btn serverlist-filter lg:hidden"
                aria-expanded={showFilters.value}
                onClick$={() => (showFilters.value = !showFilters.value)}
              >
                <ListFilter size={16} />
                Filters
                {active > 0 && (
                  <span class="lum-bg-blue rounded-full px-1.5 text-xs">
                    {active}
                  </span>
                )}
              </button>
              <SelectMenu
                id="plugin-sort"
                aria-label="Sort by"
                class="serverlist-filter"
                align="right"
                value={query.sort}
                onChange$={(e, el) =>
                  updateURL({
                    sort: el.value === 'relevance' ? '' : el.value,
                  })
                }
                values={Object.entries(SORTS).map(([value, name]) => ({
                  name,
                  value,
                }))}
              />
            </div>
          </div>

          <div class="max-lg:order-3">
            {active > 0 && (
              <button
                type="button"
                class="lum-btn lum-btn-p-1 lum-bg-transparent mt-2 text-sm"
                onClick$={() =>
                  updateURL({
                    version: '',
                    platform: '',
                    category: '',
                    openSource: false,
                  })
                }
              >
                <X size={16} />
                {active === 1 ? 'Clear filter' : `Clear ${active} filters`}
              </button>
            )}

            <div class="mt-2 flex flex-col gap-2" id="plugin-list">
              {result.rows.map((plugin) => (
                <RepoPluginCard key={plugin.slug} plugin={plugin} />
              ))}
              {result.total === 0 && (
                <div class="lum-card flex flex-col items-center gap-2 p-10 text-center">
                  <Frown size={40} class="text-lum-text-secondary opacity-60" />
                  <p class="text-lum-text-secondary font-semibold">
                    {active || query.search
                      ? 'No plugins match.'
                      : 'No plugins yet.'}
                  </p>
                </div>
              )}
            </div>

            {result.total > 0 && (
              <Pagination
                page={result.page}
                perPage={query.perPage}
                perPageOptions={PER_PAGE_OPTIONS}
                totalPages={result.totalPages}
                totalCount={result.total}
                rowsLength={result.rows.length}
                updateURL={updateURL}
                itemLabel="plugins"
              />
            )}
          </div>
        </div>
      </div>
    </section>
  );
});

export const head: DocumentHead = generateHead({
  title: 'Minecraft Plugins - Birdflop',
  description:
    'Find plugins for Paper, Folia, Purpur, Spigot, and Velocity, each with downloads for the versions it supports.',
});

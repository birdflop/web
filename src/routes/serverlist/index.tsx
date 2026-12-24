import { $, component$, useSignal } from '@qwik.dev/core';
import {
  routeLoader$,
  useNavigate,
  Link,
  type DocumentHead,
  type DocumentHeadValue,
} from '@qwik.dev/router';
import { Dropdown, Label, SelectMenu, Toggle } from '@luminescent/ui-qwik';
import Search from 'lucide-icons-qwik/icons/Search';
import Gamepad2 from 'lucide-icons-qwik/icons/Gamepad2';
import Plus from 'lucide-icons-qwik/icons/Plus';
import Tag from 'lucide-icons-qwik/icons/Tag';
import Activity from 'lucide-icons-qwik/icons/Activity';
import Frown from 'lucide-icons-qwik/icons/Frown';
import AlertCircle from 'lucide-icons-qwik/icons/AlertCircle';
import ListFilter from 'lucide-icons-qwik/icons/ListFilter';
import CheckCircle from 'lucide-icons-qwik/icons/CheckCircle';
import { generateHead } from '~/root';
import { getDB } from '~/util/db';
import {
  countOnlineServers,
  monthlyVoteLeaders,
  queryServers,
  serverTagCounts,
  type ServerListParams,
} from '~/util/serverlist/queries';
import { TAG_INFO } from '~/util/serverlist/tagInfo';
import {
  LIMITS,
  SERVER_ACCESS,
  SERVER_LANGUAGES,
  SERVER_REGIONS,
  SERVER_TAGS,
  isServerAccess,
  isServerLanguage,
  isServerRegion,
  isServerSort,
  isServerTag,
  type ServerSort,
  type ServerTag,
} from '~/util/serverlist/constants';
import { useSession } from '~/routes/plugin@auth';
import ListInfo from '~/components/ServerList/ListInfo';
import ServerCard from '~/components/ServerList/ServerCard';
import Pagination from '~/components/Elements/Pagination';
import {
  absoluteUrl,
  indexableVersion,
  jsonLdScript,
  serverListCanonicalPath,
  serverListDescription,
  serverListHeading,
  serverListTitle,
  serverListView,
} from '~/util/seo';

export const useServers = routeLoader$(async ({ url }) => {
  const sp = url.searchParams;
  const pageParam = parseInt(sp.get('page') || '1', 10);
  const page = Number.isFinite(pageParam) ? Math.max(1, pageParam) : 1;
  const perPageParam = parseInt(sp.get('perPage') || '20', 10);
  const perPage = Number.isFinite(perPageParam)
    ? Math.max(1, Math.min(100, perPageParam))
    : 20;
  const editionParam = sp.get('edition');
  const edition =
    editionParam === 'java'
      ? 'java'
      : editionParam === 'bedrock'
        ? 'bedrock'
        : 'all';
  const sortParam = sp.get('sort');
  const sort: ServerSort =
    sortParam && isServerSort(sortParam) ? sortParam : 'votes';
  const tagParam = sp.get('tag');
  const tag: ServerTag | null =
    tagParam && isServerTag(tagParam) ? tagParam : null;

  const region = sp.get('region');
  const language = sp.get('language');
  const access = sp.get('access');

  const params: ServerListParams = {
    page,
    perPage,
    search: sp.get('search') || '',
    edition,
    tag,
    sort,
    onlineOnly: sp.get('online') === 'true',
    version: (sp.get('version') || '').trim().slice(0, LIMITS.version),
    region: isServerRegion(region) ? region : null,
    language: isServerLanguage(language) ? language : null,
    access: isServerAccess(access) ? access : null,
    verifiedOnly: sp.get('verified') === 'true',
  };

  // The page still works without these, so a failure only leaves them out.
  const optional = <T,>(query: Promise<T>) =>
    query.catch((err) => {
      console.error('Error loading server list extras:', err);
      return null;
    });

  try {
    const db = getDB();
    const [result, online, tags, leaders] = await Promise.all([
      queryServers(db, params),
      optional(countOnlineServers(db, params)),
      optional(serverTagCounts(db)),
      sort === 'votes' && page === 1
        ? optional(monthlyVoteLeaders(db, params))
        : null,
    ]);
    return {
      ...params,
      rows: result.rows,
      total: result.total,
      online,
      tags: tags ?? [],
      leaders: leaders ?? [],
      statuses: result.statuses,
      // Clamped: a page past the end shows the last page.
      page: result.page,
      error: false,
    };
  } catch (err) {
    // Log the details server-side; the loader payload is public.
    console.error('Error loading servers:', err);
    return {
      ...params,
      rows: [],
      total: 0,
      online: null,
      tags: [],
      leaders: [],
      statuses: {},
      error: true,
    };
  }
});

export default component$(() => {
  const data = useServers().value;
  const session = useSession();
  const nav = useNavigate();
  const searchTimeout = useSignal<number>();

  const updateURL = $((updates: Record<string, string | number | boolean>) => {
    const url = new URL(window.location.href);
    Object.entries(updates).forEach(([k, v]) => {
      if (
        v === '' ||
        v === false ||
        (k === 'page' && v === 1) ||
        (k === 'perPage' && v === 20)
      )
        url.searchParams.delete(k);
      else url.searchParams.set(k, String(v));
    });
    // Any filter change resets to page 1 unless page itself was set.
    if (!('page' in updates)) url.searchParams.delete('page');
    void nav(url.pathname + url.search);
  });

  const debouncedSearch = $((value: string) => {
    if (searchTimeout.value) clearTimeout(searchTimeout.value);
    searchTimeout.value = setTimeout(
      () => void updateURL({ search: value }),
      300
    ) as unknown as number;
  });

  // Filters tucked into the panel, counted on its button so an active one
  // is never invisible.
  const panelFilters = [
    data.onlineOnly,
    data.verifiedOnly,
    data.version,
    data.region,
    data.language,
    data.access,
  ].filter(Boolean).length;

  const totalPages = Math.ceil(data.total / data.perPage);
  const baseRank = (data.page - 1) * data.perPage;

  return (
    <section class="page-container">
      <h1 class="page-title">
        <span class="flex flex-1 items-center gap-3">
          <Gamepad2 size={32} />
          {serverListHeading({
            tag: data.tag,
            edition: data.edition,
            version: indexableVersion(data.version),
          })}
        </span>
        {session.value?.user ? (
          <Link
            href="/serverlist/submit"
            class="lum-btn lum-bg-blue hover:lum-bg-blue/80 font-normal"
          >
            <Plus size={20} />
            Add your server
          </Link>
        ) : (
          <Link href="/serverlist/submit" class="lum-btn font-normal">
            <Plus size={20} />
            Add your server
          </Link>
        )}
      </h1>
      <p class="page-intro">
        {data.tag
          ? TAG_INFO[data.tag]
          : 'Find a Minecraft server to join, and vote for your favorites. Rankings reset monthly.'}
        {data.total > 0 &&
          ` ${data.total} ${data.total === 1 ? 'server' : 'servers'} listed${data.online === null ? '' : `, ${data.online} online now`}.`}
        {data.leaders.length > 0 &&
          ` Most votes this month: ${data.leaders.map((s) => `${s.name} (${s.votes})`).join(', ')}.`}
      </p>

      {/* Filters */}
      <div class="serverlist-filters">
        <div class="serverlist-search">
          <Search size={20} class="mx-2" />
          <input
            class="lum-input rounded-lum-1 flex-1"
            placeholder="Search servers..."
            value={data.search}
            onInput$={(e, el) => void debouncedSearch(el.value)}
          />
        </div>
        <div class="serverlist-filter-group">
          <SelectMenu
            class="serverlist-filter"
            value={data.sort}
            onChange$={(e, el) => void updateURL({ sort: el.value })}
            title="Sort by"
            values={[
              { name: 'Monthly votes', value: 'votes' },
              { name: 'Players online', value: 'players' },
              { name: 'Newest', value: 'newest' },
              { name: 'All-time votes', value: 'allTimeVotes' },
            ]}
          />
          <SelectMenu
            class="serverlist-filter"
            value={data.edition}
            onChange$={(e, el) =>
              void updateURL({ edition: el.value === 'all' ? '' : el.value })
            }
            title="Edition"
            values={[
              { name: 'All editions', value: 'all' },
              { name: 'Java', value: 'java' },
              { name: 'Bedrock', value: 'bedrock' },
            ]}
          />
          <SelectMenu
            class="serverlist-filter"
            value={data.tag ?? ''}
            onChange$={(e, el) => void updateURL({ tag: el.value })}
            title="Tag"
            values={[
              { name: 'All tags', value: '' },
              ...SERVER_TAGS.map((t) => ({ name: t, value: t })),
            ]}
          />
          <Dropdown
            align="right"
            id="filters"
            class="serverlist-filter-settings"
            panelProps={{
              class:
                'lum-grad-bg-lum-card-bg p-3 gap-3 min-w-64 max-h-none! overflow-visible!',
            }}
          >
            <span q:slot="dropdown" class="flex items-center gap-1.5">
              <ListFilter size={16} />
              <span class="sr-only md:not-sr-only">Filters</span>
              {panelFilters > 0 && (
                <span class="lum-bg-blue rounded-full px-1.5 text-xs">
                  {panelFilters}
                </span>
              )}
            </span>

            {(
              [
                ['region', 'Region', 'Any region', SERVER_REGIONS],
                ['language', 'Language', 'Any language', SERVER_LANGUAGES],
                ['access', 'Access', 'Anyone', SERVER_ACCESS],
              ] as const
            ).map(([param, label, any, options]) => (
              <Label
                key={param}
                for={`${param}-filter`}
                label={label}
                class="flex-col items-start gap-1"
              >
                <SelectMenu
                  id={`${param}-filter`}
                  class="rounded-lum-1 lum-btn-p-1 w-full text-sm"
                  value={data[param] ?? ''}
                  onChange$={(e, el) => void updateURL({ [param]: el.value })}
                  values={[
                    { name: any, value: '' },
                    ...Object.entries(options).map(([value, name]) => ({
                      name,
                      value,
                    })),
                  ]}
                />
              </Label>
            ))}

            <Toggle
              id="online-only"
              checked={data.onlineOnly}
              onChange$={(e, el) => void updateURL({ online: el.checked })}
            >
              <span class="flex items-center gap-1.5 text-sm">
                <Activity size={14} class="text-green-400" />
                Online servers only
              </span>
            </Toggle>

            <Toggle
              id="verified-only"
              checked={data.verifiedOnly}
              onChange$={(e, el) => void updateURL({ verified: el.checked })}
            >
              <span class="flex items-center gap-1.5 text-sm">
                <CheckCircle size={14} class="text-sky-400" />
                Birdflop Verified only
              </span>
            </Toggle>

            <Label
              for="version-filter"
              label="Version"
              class="flex-col items-start gap-1"
            >
              <span class="text-lum-text-secondary flex items-center gap-1.5 text-xs">
                <Tag size={14} />
                Filter by version
              </span>
              <input
                id="version-filter"
                class="lum-input rounded-lum-1 w-full py-1 text-sm"
                placeholder="e.g. 1.21"
                maxLength={LIMITS.version}
                value={data.version}
                onChange$={(e, el) => void updateURL({ version: el.value })}
              />
            </Label>
          </Dropdown>
        </div>
      </div>

      {data.error && (
        <p class="lum-card lum-bg-red/20 my-2 flex items-center gap-2">
          <AlertCircle size={20} class="text-red-400" />
          Failed to load servers. Please try again later.
        </p>
      )}

      {data.total > 0 && (
        <Pagination
          page={data.page}
          perPage={data.perPage}
          totalPages={totalPages}
          updateURL={updateURL}
          totalCount={data.total}
          rowsLength={data.rows.length}
          itemLabel="servers"
        />
      )}

      <div class="mt-2 grid grid-cols-1 gap-2">
        {data.rows.map((server, i) => (
          <ServerCard
            key={server.id}
            server={server}
            status={data.statuses[server.id] ?? null}
            rank={baseRank + i + 1}
            allTimeVotes={data.sort === 'allTimeVotes'}
          />
        ))}
        {data.rows.length === 0 && !data.error && (
          <div class="lum-card col-span-full my-10 flex flex-col items-center justify-center gap-2 p-8 text-center">
            <Frown size={40} class="text-lum-text-secondary opacity-60" />
            <p class="text-lum-text-secondary text-base font-semibold">
              No servers found matching your criteria.
            </p>
            <Link
              href="/serverlist/submit"
              class="lum-btn lum-bg-blue hover:lum-bg-blue/80 mt-2 font-normal"
            >
              <Plus size={18} />
              Be the first to add one!
            </Link>
          </div>
        )}
      </div>

      {data.total > 0 && (
        <Pagination
          page={data.page}
          perPage={data.perPage}
          totalPages={totalPages}
          updateURL={updateURL}
          totalCount={data.total}
          rowsLength={data.rows.length}
          itemLabel="servers"
        />
      )}

      <ListInfo tags={data.tags} />
    </section>
  );
});

export const head: DocumentHead = ({ resolveValue, url }) => {
  const data = resolveValue(useServers);
  // Use the page the loader actually served (it clamps past-the-end pages).
  // A custom page size shows different ranks than the same page number at
  // the default size, so those pages canonicalize to the first page.
  const view = {
    ...serverListView(url.searchParams),
    page: data.perPage === 20 ? data.page : 1,
  };

  // ItemList of the listings shown, in rank order, so search and AI answers
  // can read the ranking without running the page's scripts.
  const baseRank = (data.page - 1) * data.perPage;
  const itemList = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: serverListHeading(view),
    numberOfItems: data.total,
    itemListOrder: 'https://schema.org/ItemListOrderDescending',
    itemListElement: data.rows.map((server, i) => ({
      '@type': 'ListItem',
      position: baseRank + i + 1,
      name: server.name,
      url: absoluteUrl(`/serverlist/${server.slug}/`),
    })),
  };

  return generateHead({
    title: serverListTitle(view, new Date()),
    description: serverListDescription(view, data.total),
    head: {
      links: [
        { rel: 'canonical', href: absoluteUrl(serverListCanonicalPath(view)) },
      ],
      scripts: data.rows.length ? [jsonLdScript(itemList)] : [],
    },
  }) as DocumentHeadValue;
};

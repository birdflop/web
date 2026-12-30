import { component$, useSignal } from '@qwik.dev/core';
import { Link, routeLoader$ } from '@qwik.dev/router';
import AlertTriangle from 'lucide-icons-qwik/icons/AlertTriangle';
import Plus from 'lucide-icons-qwik/icons/Plus';
import Server from 'lucide-icons-qwik/icons/Server';
import ServerCard from '~/components/ServerList/ServerCard';
import ServerControls from '~/components/ServerList/ServerControls';
import { generateHead } from '~/root';
import { getDB } from '~/util/db';
import { sessionUserId } from '~/util/serverlist/access';
import { getMissedRewards } from '~/util/serverlist/delivery';
import { getUserServers } from '~/util/serverlist/queries';

export const useMyServers = routeLoader$(async (event) => {
  const userId = sessionUserId(event);
  // Logged-out visitors get the layout's login screen.
  if (!userId) return null;
  const db = getDB();
  const { rows, statuses } = await getUserServers(db, userId);
  const missed = await getMissedRewards(
    db,
    rows.map((server) => server.id)
  );
  return rows.map((server) => ({
    server,
    status: statuses[server.id] ?? null,
    role: server.ownerId === userId ? ('owner' as const) : ('manager' as const),
    missedRewards: missed.get(server.id) ?? 0,
  }));
});

export default component$(() => {
  const loaded = useMyServers().value;
  const removed = useSignal<number[]>([]);
  if (!loaded) return null;
  const listings = loaded.filter(
    ({ server }) => !removed.value.includes(server.id)
  );

  return (
    <section class="mx-auto flex min-h-svh max-w-6xl flex-col px-6">
      <h1 class="page-title flex-wrap">
        <span class="flex grow items-center gap-3">
          <Server size={32} />
          My servers
        </span>
        <Link
          href="/serverlist/submit"
          class="lum-btn lum-bg-blue hover:lum-bg-blue/80 font-normal"
        >
          <Plus size={20} />
          Add your server
        </Link>
      </h1>
      <p class="page-intro">The server list pages you own or help manage.</p>

      <div class="grid grid-cols-1 gap-4">
        {listings.map(({ server, status, role, missedRewards }) => {
          const { id } = server;
          return (
            <div key={id} class="flex flex-col gap-2">
              <ServerCard server={server} status={status} />
              <div class="flex flex-wrap items-center justify-between gap-2 px-2">
                <span class="text-lum-text-secondary flex flex-wrap items-center gap-x-3 text-sm">
                  {role === 'owner' ? 'You own this' : 'You manage this'}
                  {missedRewards > 0 && (
                    <Link
                      href={`/serverlist/${server.slug}/edit`}
                      class="flex items-center gap-1.5 text-yellow-400 hover:underline"
                    >
                      <AlertTriangle size={14} />
                      {missedRewards === 1
                        ? '1 vote reward is not getting through'
                        : `${missedRewards} vote rewards are not getting through`}
                    </Link>
                  )}
                </span>
                <ServerControls
                  serverId={id}
                  slug={server.slug}
                  role={role}
                  onRemoved$={() => {
                    removed.value = [...removed.value, id];
                  }}
                />
              </div>
            </div>
          );
        })}
        {listings.length === 0 && (
          <div class="lum-card my-10 flex flex-col items-center justify-center gap-2 p-8 text-center">
            <Server size={40} class="text-lum-text-secondary opacity-60" />
            <p class="text-lum-text-secondary text-base font-semibold">
              You don't have any servers on the list yet.
            </p>
            <Link href="/serverlist/submit" class="lum-btn mt-2 font-normal">
              <Plus size={18} />
              Add one for free
            </Link>
          </div>
        )}
      </div>
    </section>
  );
});

export const head = generateHead({
  title: 'My servers - Birdflop Server List',
});

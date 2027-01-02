import { component$, useSignal } from '@qwik.dev/core';
import { Link } from '@qwik.dev/router';
import AlertTriangle from 'lucide-icons-qwik/icons/AlertTriangle';
import Plus from 'lucide-icons-qwik/icons/Plus';
import Server from 'lucide-icons-qwik/icons/Server';
import ServerCard from '~/components/ServerList/ServerCard';
import ServerControls from '~/components/ServerList/ServerControls';
import type { getMyServers } from '~/util/serverlist/myServers';

interface MyServersProps {
  servers: Awaited<ReturnType<typeof getMyServers>>;
}

export default component$<MyServersProps>(({ servers }) => {
  const removed = useSignal<number[]>([]);
  const listings = servers.filter(
    ({ server }) => !removed.value.includes(server.id)
  );

  return (
    <div class="mt-4 mb-6">
      <h2 class="section-title scroll-mt-20" id="my-servers">
        <Server size={30} />
        <span class="flex-1">My Servers</span>
        <Link href="/serverlist/submit" class="lum-btn lum-bg-transparent">
          <Plus size={20} />
          Add your server
        </Link>
      </h2>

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
      </div>

      {listings.length === 0 && (
        <p>You don't have any servers on the list yet.</p>
      )}
    </div>
  );
});

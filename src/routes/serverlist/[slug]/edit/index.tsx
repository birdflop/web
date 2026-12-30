import { component$ } from '@qwik.dev/core';
import { routeLoader$, Link, useLocation } from '@qwik.dev/router';
import { eq } from 'drizzle-orm';
import Pencil from 'lucide-icons-qwik/icons/Pencil';
import ArrowLeft from 'lucide-icons-qwik/icons/ArrowLeft';
import ShieldAlert from 'lucide-icons-qwik/icons/ShieldAlert';
import { generateHead } from '~/root';
import { getDB, servers, serverspulseLinks } from '~/util/db';
import DeliveryStatus from '~/components/ServerList/DeliveryStatus';
import ManagersPanel from '~/components/ServerList/ManagersPanel';
import ServerForm from '~/components/ServerList/ServerForm';
import ServersPulseLinkPanel from '~/components/ServerList/ServersPulseLinkPanel';
import { getPluginDetails } from '~/util/plugins/details';
import { getServerRole } from '~/util/serverlist/access';
import { isOwnerRole } from '~/util/serverlist/constants';
import { getDeliverySummary } from '~/util/serverlist/delivery';
import { getServerTeam } from '~/util/serverlist/managers';
import { movedOrMissing } from '~/util/serverlist/slugs';
import { uploadsBucket } from '~/util/serverlist/uploads';

export const useEditServer = routeLoader$(async (event) => {
  const db = getDB();
  const server = await db
    .select()
    .from(servers)
    .where(eq(servers.slug, event.params.slug))
    .get();
  if (!server) throw await movedOrMissing(event, db, 'edit/');

  // Only someone who manages the listing receives the row: loader payloads are
  // readable regardless of what the page renders.
  const role = await getServerRole(db, event, server);
  if (!role) return null;

  const [spLink, plugins, delivery, team] = await Promise.all([
    // Explicit safe columns only — the row also carries the secret linkToken,
    // which must never enter a loader payload (hard rule: never send it to a
    // browser).
    db
      .select({
        slug: serverspulseLinks.slug,
        status: serverspulseLinks.linkStatus,
      })
      .from(serverspulseLinks)
      .where(eq(serverspulseLinks.serverId, server.id))
      .get(),
    // All plugins, hidden ones included, so the owner can toggle each one.
    getPluginDetails(server.plugins),
    getDeliverySummary(db, server.id),
    isOwnerRole(role) ? getServerTeam(db, server.id) : null,
  ]);
  return {
    // Anyone with the token can send fake votes, so managers only learn
    // whether there is one.
    server: {
      ...server,
      votifierToken: isOwnerRole(role) ? server.votifierToken : null,
      hasVotifierToken: !!server.votifierToken,
    },
    serverspulse: spLink ?? null,
    plugins,
    delivery,
    team,
    canUpload: !!uploadsBucket(event),
  };
});

export default component$(() => {
  const data = useEditServer().value;
  const { slug } = useLocation().params;

  return (
    <section class="page-container">
      <h1 class="page-title">
        <Pencil size={32} />
        Edit {data?.server.name ?? 'server'}
      </h1>
      <Link href={`/serverlist/${slug}`} class="serverlist-back-link mb-4">
        <ArrowLeft size={16} />
        Back to listing
      </Link>

      {data ? (
        <ServerForm
          mode="edit"
          canUpload={data.canUpload}
          initial={data.server}
          plugins={data.plugins}
        >
          <DeliveryStatus q:slot="votifier" delivery={data.delivery} />
          <ServersPulseLinkPanel
            serverId={data.server.id}
            initial={data.serverspulse}
          />
          {data.team && (
            <ManagersPanel
              serverId={data.server.id}
              slug={data.server.slug}
              initial={data.team}
            />
          )}
        </ServerForm>
      ) : (
        <p class="lum-card lum-bg-red/20 flex items-center gap-2">
          <ShieldAlert size={20} class="text-red-400" />
          You don't have permission to edit this listing.
        </p>
      )}
    </section>
  );
});

export const head = generateHead({
  title: 'Edit server - Birdflop Server List',
});

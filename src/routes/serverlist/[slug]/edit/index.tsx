import { component$ } from '@qwik.dev/core';
import { routeLoader$, Link } from '@qwik.dev/router';
import { eq } from 'drizzle-orm';
import Pencil from 'lucide-icons-qwik/icons/Pencil';
import ArrowLeft from 'lucide-icons-qwik/icons/ArrowLeft';
import ShieldAlert from 'lucide-icons-qwik/icons/ShieldAlert';
import { generateHead } from '~/root';
import { getDB, servers, serverspulseLinks } from '~/util/db';
import { checkAdmin } from '~/routes/layout';
import ServerForm from '~/components/ServerList/ServerForm';
import ServersPulseLinkPanel from '~/components/ServerList/ServersPulseLinkPanel';
import { Session } from '@auth/qwik';
import { getPluginDetails } from '~/util/plugins/details';

export const useEditServer = routeLoader$(async (event) => {
  const db = getDB();
  const server = await db
    .select()
    .from(servers)
    .where(eq(servers.slug, event.params.slug))
    .get();
  if (!server) throw event.error(404, 'Server not found');

  const session = event.sharedMap.get('session') as Session | undefined;
  const canManage =
    checkAdmin(event) ||
    (!!session?.user?.id && session.user.id === server.ownerId);

  // Explicit safe columns only — the row also carries the secret linkToken,
  // which must never enter a loader payload (hard rule: never send it to a
  // browser).
  const spLink = canManage
    ? await db
        .select({
          slug: serverspulseLinks.slug,
          linkStatus: serverspulseLinks.linkStatus,
        })
        .from(serverspulseLinks)
        .where(eq(serverspulseLinks.serverId, server.id))
        .get()
    : undefined;

  // All plugins, hidden ones included, so the owner can toggle each one.
  const plugins = canManage ? await getPluginDetails(server.plugins) : [];

  // Only owners/admins receive the row — it carries the Votifier token, and
  // loader payloads are readable regardless of what the page renders.
  return {
    server: canManage ? server : null,
    serverspulse:
      canManage && spLink
        ? {
            slug: spLink.slug,
            status: spLink.linkStatus,
          }
        : null,
    plugins,
    slug: event.params.slug,
    canManage,
  };
});

export default component$(() => {
  const { server, serverspulse, plugins, slug, canManage } =
    useEditServer().value;

  return (
    <section class="page-container">
      <h1 class="page-title">
        <Pencil size={32} />
        Edit {server ? server.name : 'server'}
      </h1>
      <Link href={`/serverlist/${slug}`} class="serverlist-back-link mb-4">
        <ArrowLeft size={16} />
        Back to listing
      </Link>

      {canManage && server ? (
        <ServerForm mode="edit" initial={server} plugins={plugins}>
          <ServersPulseLinkPanel serverId={server.id} initial={serverspulse} />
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

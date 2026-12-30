import { $, component$, useContext, useSignal } from '@qwik.dev/core';
import { Link, routeLoader$, useLocation, useNavigate } from '@qwik.dev/router';
import { eq } from 'drizzle-orm';
import UserPlus from 'lucide-icons-qwik/icons/UserPlus';
import LoginPrompt from '~/components/ServerList/LoginPrompt';
import ServerCard from '~/components/ServerList/ServerCard';
import { generateHead } from '~/root';
import { useSession } from '~/routes/plugin@auth';
import { getDB, servers } from '~/util/db';
import { Notification, NotificationContext } from '~/util/Notification';
import { getServerRole } from '~/util/serverlist/access';
import { acceptServerInvite, findInvite } from '~/util/serverlist/managers';
import { getListedServer } from '~/util/serverlist/queries';

export const useInvite = routeLoader$(async (event) => {
  // The address is a secret until it is used, so nothing may keep a copy.
  event.cacheControl({ noStore: true, private: true });
  const db = getDB();
  const invite = await findInvite(db, event.params.token);
  if (!invite) return null;
  const listed = await getListedServer(db, eq(servers.id, invite.server.id));
  if (!listed) return null;
  return { ...listed, role: await getServerRole(db, event, invite.server) };
});

export default component$(() => {
  const invite = useInvite().value;
  const session = useSession();
  const { token } = useLocation().params;
  const notifications = useContext(NotificationContext);
  const nav = useNavigate();
  const busy = useSignal(false);

  const accept = $(async () => {
    busy.value = true;
    const result = await acceptServerInvite(token);
    busy.value = false;
    notifications.push(
      new Notification()
        .setTitle(result.success ? "You're a manager" : 'Could not accept')
        .setDescription(
          result.success ? 'You can edit this listing now.' : result.error
        )
        .setBgColor(
          result.success ? 'lum-grad-bg-green/50' : 'lum-grad-bg-red/50'
        )
        .setPersist(!result.success)
        .toJSON()
    );
    if (result.success) await nav(`/serverlist/${result.slug}`);
  });

  return (
    <section class="page-container">
      <h1 class="page-title">
        <UserPlus size={32} />
        {invite
          ? `Help manage ${invite.server.name}`
          : 'This invite no longer works'}
      </h1>
      <p class="page-intro">
        {invite
          ? 'Its owner invited you to help run this listing. Managers can edit the page, its plugins and its Votifier settings.'
          : 'It has expired, was revoked, or was already used. Ask the owner of the listing for a new link.'}
      </p>

      {invite ? (
        <>
          <ServerCard server={invite.server} status={invite.status} />
          <div class="lum-card mt-4 items-start gap-3">
            {invite.role === 'owner' || invite.role === 'manager' ? (
              <>
                <p>You already manage this listing.</p>
                <Link
                  href={`/serverlist/${invite.server.slug}/edit`}
                  class="lum-btn"
                >
                  Edit listing
                </Link>
              </>
            ) : session.value?.user ? (
              <>
                <p>
                  Accepting uses up the link. You can stop managing the listing
                  at any time.
                </p>
                <button
                  class="lum-btn lum-bg-blue hover:lum-bg-blue/80"
                  disabled={busy.value}
                  onClick$={accept}
                >
                  <UserPlus size={18} />
                  {busy.value ? 'Accepting...' : 'Accept invite'}
                </button>
              </>
            ) : (
              <LoginPrompt>You need to be logged in to accept.</LoginPrompt>
            )}
          </div>
        </>
      ) : (
        <Link href="/serverlist" class="lum-btn self-start">
          Browse servers
        </Link>
      )}
    </section>
  );
});

export const head = generateHead({
  title: 'Manage a listing - Birdflop Server List',
  head: {
    meta: [
      { name: 'robots', content: 'noindex' },
      { name: 'referrer', content: 'no-referrer' },
    ],
  },
});

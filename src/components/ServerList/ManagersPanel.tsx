// Owner-only panel (edit page): who else may edit the listing, one-time invite
// links for more people, and handing the listing over to one of them.
import { $, component$, useContext, useStore } from '@qwik.dev/core';
import { useNavigate } from '@qwik.dev/router';
import Crown from 'lucide-icons-qwik/icons/Crown';
import Link2 from 'lucide-icons-qwik/icons/Link2';
import Trash2 from 'lucide-icons-qwik/icons/Trash2';
import UserPlus from 'lucide-icons-qwik/icons/UserPlus';
import Users from 'lucide-icons-qwik/icons/Users';
import X from 'lucide-icons-qwik/icons/X';
import Avatar from '~/components/Elements/Avatar';
import Output from '~/components/Elements/Output';
import { Notification, NotificationContext } from '~/util/Notification';
import { INVITE_TTL_MS } from '~/util/serverlist/constants';
import {
  createServerInvite,
  removeServerManager,
  revokeServerInvite,
  transferServer,
  type ServerTeam,
} from '~/util/serverlist/managers';

const DAY_MS = 24 * 60 * 60 * 1000;

function expiresIn(at: Date): string {
  const days = Math.ceil((at.getTime() - Date.now()) / DAY_MS);
  return days > 1 ? `expires in ${days} days` : 'expires today';
}

export default component$<{
  serverId: number;
  slug: string;
  initial: ServerTeam;
}>(({ serverId, slug, initial }) => {
  const notifications = useContext(NotificationContext);
  const nav = useNavigate();
  const state = useStore({
    ...initial,
    // The link that was just made. Only its hash is stored, so this is the one
    // time it can be shown.
    link: null as { id: number; url: string } | null,
    // Whose transfer is waiting to be confirmed.
    confirming: null as string | null,
    busy: false,
  });

  const fail = $((title: string, error: string) => {
    notifications.push(
      new Notification()
        .setTitle(title)
        .setDescription(error)
        .setBgColor('lum-grad-bg-red/50')
        .setPersist(true)
        .toJSON()
    );
  });

  const createInvite = $(async () => {
    state.busy = true;
    const result = await createServerInvite(serverId);
    state.busy = false;
    if (!result.success) return fail('Could not create invite', result.error);
    state.invites = [...state.invites, result.invite];
    state.link = { id: result.invite.id, url: result.url };
  });

  const revokeInvite = $(async (id: number) => {
    state.busy = true;
    const result = await revokeServerInvite(serverId, id);
    state.busy = false;
    if (!result.success) return fail('Could not revoke invite', result.error);
    state.invites = state.invites.filter((invite) => invite.id !== id);
    if (state.link?.id === id) state.link = null;
  });

  const removeManager = $(async (id: string) => {
    state.busy = true;
    const result = await removeServerManager(serverId, id);
    state.busy = false;
    if (!result.success) return fail('Could not remove manager', result.error);
    state.managers = state.managers.filter((manager) => manager.id !== id);
  });

  const transfer = $(async (id: string, name: string) => {
    state.busy = true;
    const result = await transferServer(serverId, id);
    state.busy = false;
    if (!result.success) return fail('Could not transfer', result.error);
    notifications.push(
      new Notification()
        .setTitle('Listing transferred')
        .setDescription(`${name} owns this listing now.`)
        .setBgColor('lum-grad-bg-green/50')
        .toJSON()
    );
    await nav(`/serverlist/${slug}`);
  });

  return (
    <div class="lum-card gap-3">
      <h2 class="serverlist-panel-heading">
        <Users size={20} />
        Managers
      </h2>
      <p class="text-lum-text-secondary text-sm">
        Managers can edit this listing and its plugins. They can replace your
        Votifier token but not see it, and only you can delete the listing, give
        it away or choose who manages it.
      </p>

      {state.managers.map((manager) => {
        const { id } = manager;
        const name = manager.name || 'User';
        return (
          <div key={id} class="flex flex-wrap items-center gap-2 text-sm">
            <Avatar
              src={manager.image ?? '/branding/icon.png'}
              alt={name}
              size={24}
            />
            <span class="min-w-0 flex-1 truncate font-semibold">{name}</span>
            {state.confirming === id ? (
              <>
                <span class="text-lum-text-secondary">
                  Make {name} the owner? You stay on as a manager.
                </span>
                <button
                  class="serverlist-action-btn lum-bg-red/40 hover:lum-bg-red/60"
                  disabled={state.busy}
                  onClick$={() => transfer(id, name)}
                >
                  <Crown size={14} />
                  Confirm
                </button>
                <button
                  class="serverlist-action-btn lum-bg-transparent hover:lum-bg-lum-input-bg/40"
                  onClick$={() => (state.confirming = null)}
                >
                  <X size={14} />
                  Cancel
                </button>
              </>
            ) : (
              <>
                <button
                  class="serverlist-action-btn lum-bg-lum-input-bg/40"
                  disabled={state.busy}
                  onClick$={() => (state.confirming = id)}
                >
                  <Crown size={14} />
                  Make owner
                </button>
                <button
                  class="serverlist-action-btn lum-bg-red/30 hover:lum-bg-red/50"
                  disabled={state.busy}
                  onClick$={() => removeManager(id)}
                >
                  <Trash2 size={14} />
                  Remove
                </button>
              </>
            )}
          </div>
        );
      })}

      {state.invites.map(({ id, expiresAt }) => (
        <div key={id} class="flex flex-col gap-2">
          <div class="serverlist-stat-row text-sm">
            <span class="serverlist-stat-label">
              <Link2 size={16} />
              Invite link, {expiresIn(expiresAt)}
            </span>
            <button
              class="serverlist-action-btn lum-bg-red/30 hover:lum-bg-red/50"
              disabled={state.busy}
              onClick$={() => revokeInvite(id)}
            >
              <Trash2 size={14} />
              Revoke
            </button>
          </div>
          {state.link?.id === id && (
            <>
              <Output
                compact
                title="Copy invite link"
                value={state.link.url}
                class="serverlist-code"
              />
              <p class="text-lum-text-secondary text-xs">
                Copy it now, because it won't be shown again.
              </p>
            </>
          )}
        </div>
      ))}

      <button
        class="lum-btn self-start"
        disabled={state.busy}
        onClick$={createInvite}
      >
        <UserPlus size={18} />
        Create invite link
      </button>
      <p class="text-lum-text-secondary text-xs">
        A link works once, for one person, within {INVITE_TTL_MS / DAY_MS} days.
      </p>
    </div>
  );
});

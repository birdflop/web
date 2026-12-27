// Shown on a listing nobody owns: how its real owner takes it over.
import { $, component$, useContext, useSignal } from '@qwik.dev/core';
import { useNavigate } from '@qwik.dev/router';
import BadgeCheck from 'lucide-icons-qwik/icons/BadgeCheck';
import Output from '~/components/Elements/Output';
import { useSession, useSignIn } from '~/routes/plugin@auth';
import { Notification, NotificationContext } from '~/util/Notification';
import { claimServer, getClaimProof } from '~/util/serverlist/actions';

const codeClass =
  'lum-bg-lum-input-bg/40 hover:lum-bg-lum-input-bg/60 rounded-lum-1 cursor-pointer p-1.5 px-2 text-left font-mono text-xs break-all';

export default component$<{ serverId: number }>(({ serverId }) => {
  const session = useSession();
  const signIn = useSignIn();
  const nav = useNavigate();
  const notifications = useContext(NotificationContext);
  const proof = useSignal<{ code: string; dnsName: string | null }>();
  const busy = useSignal(false);

  const showError = $((description: string) => {
    notifications.push(
      new Notification()
        .setTitle('Could not claim')
        .setDescription(description)
        .setBgColor('lum-grad-bg-red/50')
        .setPersist(true)
        .toJSON()
    );
  });

  const start = $(async () => {
    busy.value = true;
    try {
      const result = await getClaimProof(serverId);
      if (result.success)
        proof.value = { code: result.code, dnsName: result.dnsName };
      else await showError(result.error);
    } finally {
      busy.value = false;
    }
  });

  const check = $(async () => {
    busy.value = true;
    try {
      const result = await claimServer(serverId);
      if (result.success) await nav(`/serverlist/${result.slug}/edit/`);
      else await showError(result.error);
    } finally {
      busy.value = false;
    }
  });

  return (
    <div class="lum-card gap-3">
      <h2 class="serverlist-panel-heading">
        <BadgeCheck size={20} />
        Is this your server?
      </h2>
      <p class="text-lum-text-secondary text-sm">
        Nobody has claimed this listing, and its details may be incomplete.
        Claim it to edit the page, reward voters in-game, or remove it.
      </p>
      {!session.value?.user ? (
        <button
          class="lum-btn self-start"
          onClick$={() =>
            signIn.submit({
              providerId: 'discord',
              options: { redirectTo: location.href },
            })
          }
        >
          Log in to claim
        </button>
      ) : !proof.value ? (
        <button
          class="lum-btn self-start"
          disabled={busy.value}
          onClick$={start}
        >
          Claim this server
        </button>
      ) : (
        <>
          <div class="flex flex-col gap-2 text-sm">
            {proof.value.dnsName && (
              <>
                <p>Add this TXT record to your domain:</p>
                <Output
                  compact
                  title="Copy record name"
                  value={proof.value.dnsName}
                  class={codeClass}
                />
              </>
            )}
            <Output
              compact
              title="Copy code"
              value={proof.value.code}
              class={codeClass}
            />
            <p class="text-lum-text-secondary">
              {proof.value.dnsName
                ? 'Or put the code anywhere in your MOTD instead. DNS changes can take a few minutes to show up. You can remove it once the claim goes through.'
                : 'Put this code anywhere in your MOTD, then check below. You can remove it once the claim goes through.'}
            </p>
          </div>
          <button
            class="lum-btn lum-bg-blue hover:lum-bg-blue/80 self-start"
            disabled={busy.value}
            onClick$={check}
          >
            {busy.value ? 'Checking...' : 'Check and claim'}
          </button>
        </>
      )}
    </div>
  );
});

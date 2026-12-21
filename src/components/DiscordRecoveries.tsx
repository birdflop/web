import { $, component$, useSignal } from '@qwik.dev/core';
import { Toggle } from '@luminescent/ui-qwik';
import { listRecoveries, decideRecovery } from '~/util/admin/discordRecovery';

export default component$(() => {
  const requests = useSignal<Awaited<ReturnType<typeof listRecoveries>>>();
  const verified = useSignal('');
  const message = useSignal('');
  const busy = useSignal(false);
  const refresh = $(async (id?: string, decision?: 'approve' | 'deny') => {
    if (busy.value) return;
    busy.value = true;
    message.value = '';
    verified.value = '';
    try {
      if (id && decision) {
        const saved = await decideRecovery(id, decision);
        message.value = !saved
          ? 'Request expired or unavailable.'
          : decision === 'approve'
            ? 'Approved. Ask the user to sign in again before the deadline.'
            : 'Request closed. The original link is unchanged.';
      }
      requests.value = await listRecoveries();
    } catch {
      message.value =
        'Could not refresh recovery requests. Reload to check their status.';
    } finally {
      busy.value = false;
    }
  });

  return (
    <section class="lum-card mb-4 items-start gap-3">
      <h2 class="text-xl!">Discord account recovery</h2>
      <button class="lum-btn" disabled={busy.value} onClick$={() => refresh()}>
        {requests.value ? 'Refresh requests' : 'Review requests'}
      </button>
      <p role="status">{message.value}</p>
      {requests.value?.length === 0 && <p>No active requests.</p>}
      {!!requests.value?.length && (
        <p class="text-lum-text-secondary">
          Match the ticket author’s Discord ID to the new ID. Confirm ownership
          independently through the original Discord account or a previously
          verified support contact. A matching name, email or screenshot is
          insufficient. If unsure, decline. Approval lets the new account
          replace the original link and sign out all devices on its next login
          within 30 minutes.
        </p>
      )}
      {requests.value?.map((request) => (
        <div
          class="lum-card lum-bg-lum-input-bg/30 w-full gap-3"
          key={request.requestId}
        >
          <p>
            Original Discord ID <code>{request.originalDiscordId}</code>
          </p>
          <p>
            New Discord ID <code>{request.newDiscordId}</code>
          </p>
          <p>
            {request.approved ? 'Approved until' : 'Pending until'}{' '}
            {new Date(request.expires).toUTCString()}
          </p>
          {!request.approved && (
            <Toggle
              checkbox
              id={request.requestId}
              checked={verified.value === request.requestId}
              onChange$={(_, el) =>
                (verified.value = el.checked ? request.requestId : '')
              }
            >
              I verified ownership of the original account and the ticket
              author’s ID.
            </Toggle>
          )}
          <div class="flex flex-wrap gap-2">
            {!request.approved && (
              <button
                class="lum-btn lum-bg-blue disabled:opacity-50"
                disabled={busy.value || verified.value !== request.requestId}
                onClick$={() => refresh(request.requestId, 'approve')}
              >
                Approve recovery
              </button>
            )}
            <button
              class="lum-btn"
              disabled={busy.value}
              onClick$={() => refresh(request.requestId, 'deny')}
            >
              {request.approved ? 'Revoke approval' : 'Decline'}
            </button>
          </div>
        </div>
      ))}
    </section>
  );
});

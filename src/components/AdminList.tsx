import { $, component$, useSignal } from '@qwik.dev/core';
import { listAdmins } from '~/util/admin/adminList';

export default component$(() => {
  const admins = useSignal<Awaited<ReturnType<typeof listAdmins>>>();
  const message = useSignal('');
  const busy = useSignal(false);
  const refresh = $(async () => {
    if (busy.value) return;
    busy.value = true;
    message.value = '';
    try {
      admins.value = await listAdmins();
    } catch {
      message.value = 'Could not load admins. Reload to try again.';
    } finally {
      busy.value = false;
    }
  });

  return (
    <section class="lum-card mb-4 items-start gap-3">
      <h2 class="text-xl!">Admins</h2>
      <button class="lum-btn" disabled={busy.value} onClick$={refresh}>
        {admins.value ? 'Refresh admins' : 'Show admins'}
      </button>
      <p role="status">{message.value}</p>
      {!!admins.value?.length && (
        <div class="w-full overflow-x-auto">
          <table class="w-full text-left text-sm">
            <thead class="text-lum-text-secondary">
              <tr>
                {['Name', 'Discord', 'ID', 'Setting'].map((heading) => (
                  <th key={heading} scope="col" class="py-2 pr-6">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {admins.value.map(({ id, name, username, setting }) => (
                <tr
                  key={`${setting}-${id}`}
                  class="border-lum-border/10 border-t"
                >
                  <td class="py-2 pr-6 whitespace-nowrap">
                    {name ?? username ?? 'No account found'}
                  </td>
                  <td class="py-2 pr-6">{username}</td>
                  <td class="py-2 pr-6 font-mono whitespace-nowrap">{id}</td>
                  <td class="py-2 font-mono">{setting}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
});

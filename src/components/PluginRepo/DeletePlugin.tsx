import { $, component$, useContext, useSignal } from '@qwik.dev/core';
import { useNavigate } from '@qwik.dev/router';
import Trash2 from 'lucide-icons-qwik/icons/Trash2';
import { Notification, NotificationContext } from '~/util/Notification';
import { deletePlugin, deletePluginVersion } from '~/util/pluginRepo/actions';

interface DeletePluginProps {
  pluginId: number;
  versions: { id: number; number: string }[];
}

/** Deletes one version, or the whole plugin. Both ask first. */
export default component$<DeletePluginProps>(({ pluginId, versions }) => {
  const notifications = useContext(NotificationContext);
  const nav = useNavigate();
  // Kept, because reading a prop on the first click can throw while the page is
  // still loading its data.
  const plugin = useSignal(pluginId);
  const removed = useSignal<number[]>([]);
  // A version's ID, or 0 for the plugin itself.
  const confirming = useSignal<number>();
  const busy = useSignal(false);
  const left = versions.filter(({ id }) => !removed.value.includes(id));

  const remove = $(async (versionId: number) => {
    busy.value = true;
    const result = versionId
      ? await deletePluginVersion(versionId)
      : await deletePlugin(plugin.value);
    busy.value = false;
    confirming.value = undefined;
    if (!result.success)
      notifications.push(
        new Notification()
          .setTitle('Could not delete')
          .setDescription(result.error)
          .setBgColor('lum-grad-bg-red/50')
          .toJSON()
      );
    else if (versionId) removed.value = [...removed.value, versionId];
    else await nav('/plugins/');
  });

  const rows = [
    ...(left.length > 1
      ? left.map(({ id, number }) => ({ id, name: `Version ${number}` }))
      : []),
    { id: 0, name: 'The whole plugin' },
  ];

  return (
    <div class="lum-card mt-4 gap-3">
      <h2 class="serverlist-panel-heading">
        <Trash2 size={20} />
        Delete
      </h2>
      {rows.map(({ id, name }) => (
        <div key={id} class="flex flex-wrap items-center gap-2">
          <span class="flex-1">{name}</span>
          {confirming.value === id ? (
            <>
              <button
                type="button"
                class="lum-btn lum-btn-p-1 lum-bg-red hover:lum-bg-red/80"
                disabled={busy.value}
                onClick$={() => remove(id)}
              >
                Delete for good
              </button>
              <button
                type="button"
                class="lum-btn lum-btn-p-1"
                disabled={busy.value}
                onClick$={() => (confirming.value = undefined)}
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              class="lum-btn lum-btn-p-1 lum-bg-red/40 hover:lum-bg-red/60"
              aria-label={`Delete ${name}`}
              onClick$={() => (confirming.value = id)}
            >
              <Trash2 size={16} />
              Delete
            </button>
          )}
        </div>
      ))}
    </div>
  );
});

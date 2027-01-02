import { component$, useContext, useStore } from '@qwik.dev/core';
import { Toggle } from '@luminescent/ui-qwik';
import FastForward from 'lucide-icons-qwik/icons/FastForward';
import { Notification, NotificationContext } from '~/util/Notification';
import { setForwardCompatible } from '~/util/pluginRepo/actions';
import { currentBuilds } from '~/util/pluginRepo/query';
import type { RepoPlugin } from '~/util/pluginRepo/types';

/** Changes the setting on versions that are already out. Saves right away. */
export default component$<{ plugin: RepoPlugin }>(({ plugin }) => {
  const notifications = useContext(NotificationContext);
  const builds = currentBuilds(plugin);
  const on = useStore<Record<number, boolean>>(
    Object.fromEntries(builds.map((v) => [v.id, v.forwardCompatible]))
  );

  return (
    <div class="lum-card mt-4 gap-3">
      <h2 class="serverlist-panel-heading">
        <FastForward size={20} />
        Forward compatible
      </h2>
      {builds.map(({ id, number }) => (
        <Toggle
          key={id}
          id={`forward-compatible-${id}`}
          checked={on[id]}
          onChange$={async (e, el) => {
            const wanted = el.checked;
            on[id] = wanted;
            const result = await setForwardCompatible(id, wanted).catch(() => ({
              success: false as const,
              error: 'Please try again.',
            }));
            if (result.success) return;
            on[id] = !wanted;
            el.checked = !wanted;
            notifications.push(
              new Notification()
                .setTitle('Could not save')
                .setDescription(result.error)
                .setBgColor('lum-grad-bg-red/50')
                .toJSON()
            );
          }}
        >
          Version {number}
        </Toggle>
      ))}
    </div>
  );
});

import {
  component$,
  useContext,
  useContextProvider,
  useSignal,
  useVisibleTask$,
} from '@qwik.dev/core';

import {
  privatePresetsContext,
  savedPresetsContext,
} from '../resources/rgb/presets';
import { useSession } from '~/routes/plugin@auth';
import { generateHead } from '~/root';
import MyServers from '~/components/ServerList/MyServers';
import MyPlugins from '~/components/PluginRepo/MyPlugins';
import MyPrivatePresets from '~/components/rgbirdflop/presets/MyPrivatePresets';
import UsersPublicPresets, {
  getUsersPresets,
} from '~/components/rgbirdflop/presets/UsersPublicPresets';
import { routeLoader$ } from '@qwik.dev/router';
import { Notification, NotificationContext } from '~/util/Notification';
import { getMyServers } from '~/util/serverlist/myServers';
import { getDB } from '~/util/db';
import { getPlugins } from '~/util/pluginRepo/catalog';
import { useIsAdmin } from '~/routes/layout';
import { Session } from '@auth/qwik';

export const useMyServers = routeLoader$((event) => getMyServers(event));

export const useMyPlugins = routeLoader$(async ({ sharedMap }) => {
  const session = sharedMap.get('session') as Session | undefined;
  const ownerId = session?.user?.id;
  if (!ownerId) return [];
  const plugins = await getPlugins(getDB(), { ownerId });
  return plugins.sort((a, b) => b.updated.localeCompare(a.updated));
});

export const useUser = routeLoader$(async ({ sharedMap }) => {
  const session = sharedMap.get('session') as Session | undefined;
  // Logged-out visitors still get the layout's "not logged in" screen,
  // which shows their debug ID — don't error the whole page.
  if (!session?.user?.id)
    return { userInfo: null, userPresets: [], errors: [] };
  return getUsersPresets(session.user.id);
});

export default component$(() => {
  const notifications = useContext(NotificationContext);

  const session = useSession();
  const loggedIn = !!session.value?.user;

  const privatePresets = useSignal(session.value?.user?.privatePresets ?? []);
  useContextProvider(privatePresetsContext, privatePresets);

  const savedPresets = useSignal(session.value?.user?.savedPresets ?? []);
  useContextProvider(savedPresetsContext, savedPresets);

  const { userInfo, userPresets, errors } = useUser().value;
  const servers = useMyServers().value;
  const plugins = useMyPlugins().value;
  const isAdmin = useIsAdmin().value;
  // oxlint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(() => {
    if (errors.length > 0) {
      errors.forEach((error) => {
        const notification = new Notification()
          .setTitle('Error fetching user data')
          .setDescription(`Error: ${error}`)
          .setBgColor('lum-grad-bg-red/50')
          .setPersist(true);
        notifications.push(notification.toJSON());
      });
    }
  });

  // The layout shows the login prompt (with the debug ID) instead
  if (!loggedIn) return null;

  return (
    <section class="mx-auto flex min-h-svh max-w-6xl flex-col px-6">
      <MyServers servers={servers} />
      {plugins.length > 0 && <MyPlugins plugins={plugins} canEdit={isAdmin} />}
      <UsersPublicPresets
        userInfo={userInfo}
        userPresets={userPresets}
        errors={errors}
      />
      <MyPrivatePresets />
    </section>
  );
});

export const head = generateHead({});

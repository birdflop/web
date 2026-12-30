import { component$ } from '@qwik.dev/core';
import { routeLoader$ } from '@qwik.dev/router';
import Plus from 'lucide-icons-qwik/icons/Plus';
import { generateHead } from '~/root';
import { useSession } from '~/routes/plugin@auth';
import LoginPrompt from '~/components/ServerList/LoginPrompt';
import ServerForm from '~/components/ServerList/ServerForm';
import { uploadsBucket } from '~/util/serverlist/uploads';

export const useCanUpload = routeLoader$((event) => !!uploadsBucket(event));

export default component$(() => {
  const session = useSession();
  const canUpload = useCanUpload();

  return (
    <section class="page-container">
      <h1 class="page-title">
        <Plus size={32} />
        Add your server
      </h1>
      <p class="page-intro">
        List your Minecraft server for free. Your listing goes live immediately
        and you can edit it any time.
      </p>

      {session.value?.user ? (
        <ServerForm mode="create" canUpload={canUpload.value} />
      ) : (
        <div class="lum-card items-start gap-3">
          <LoginPrompt>
            You need to be logged in to add a server, so you can manage your
            listing later.
          </LoginPrompt>
        </div>
      )}
    </section>
  );
});

export const head = generateHead({
  title: 'Add Your Minecraft Server for Free - Birdflop Server List',
  description:
    'List your Java or Bedrock Minecraft server for free. It goes live immediately, is ranked by player votes that reset monthly, and supports Votifier rewards.',
});

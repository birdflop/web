import { component$ } from '@qwik.dev/core';
import { Form } from '@qwik.dev/router';
import Plus from 'lucide-icons-qwik/icons/Plus';
import Lock from 'lucide-icons-qwik/icons/Lock';
import SiDiscord from 'simple-icons-qwik/icons/SiDiscord';
import { generateHead } from '~/root';
import { useSession, useSignIn } from '~/routes/plugin@auth';
import ServerForm from '~/components/ServerList/ServerForm';

export default component$(() => {
  const session = useSession();
  const signIn = useSignIn();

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
        <ServerForm mode="create" />
      ) : (
        <div class="lum-card items-start gap-3">
          <p class="flex items-center gap-2">
            <Lock size={18} class="text-lum-text-secondary shrink-0" />
            You need to be logged in to add a server, so you can manage your
            listing later.
          </p>
          <Form action={signIn}>
            <input type="hidden" name="providerId" value="discord" />
            <input
              type="hidden"
              name="options.redirectTo"
              value="/serverlist/submit"
            />
            <button class="lum-btn lum-bg-blue hover:lum-bg-blue/80 flex items-center gap-2">
              <SiDiscord size={18} />
              Login with Discord
            </button>
          </Form>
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

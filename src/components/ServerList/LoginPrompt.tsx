import { component$, Slot } from '@qwik.dev/core';
import { Form, useLocation } from '@qwik.dev/router';
import Lock from 'lucide-icons-qwik/icons/Lock';
import SiDiscord from 'simple-icons-qwik/icons/SiDiscord';
import { useSignIn } from '~/routes/plugin@auth';

/** Why an account is needed here, with a login that returns to this page. */
export default component$(() => {
  const signIn = useSignIn();
  const { url } = useLocation();
  return (
    <>
      <p class="flex items-center gap-2">
        <Lock size={18} class="text-lum-text-secondary shrink-0" />
        <Slot />
      </p>
      <Form action={signIn}>
        <input type="hidden" name="providerId" value="discord" />
        <input type="hidden" name="options.redirectTo" value={url.pathname} />
        <button class="lum-btn lum-bg-blue hover:lum-bg-blue/80 flex items-center gap-2">
          <SiDiscord size={18} />
          Login with Discord
        </button>
      </Form>
    </>
  );
});

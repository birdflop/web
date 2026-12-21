import { component$, useSignal, useVisibleTask$ } from '@qwik.dev/core';
import { Link, useLocation } from '@qwik.dev/router';
import SiDiscord from 'simple-icons-qwik/icons/SiDiscord';
import { discordLink } from '~/components/Elements/Nav';
import { generateHead } from '~/root';

export default component$(() => {
  const location = useLocation();
  const needsVerification = location.url.searchParams.has('verify');
  const remaining = useSignal(15);
  const paused = useSignal(false);

  // oxlint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(({ cleanup }) => {
    if (needsVerification) return;
    const timer = setInterval(() => {
      if (paused.value) return;
      remaining.value--;
      if (remaining.value <= 0) {
        clearInterval(timer);
        window.location.replace(discordLink);
      }
    }, 1000);
    cleanup(() => clearInterval(timer));
  });

  return (
    <section class="page-container">
      <div class="lum-card mx-auto mt-12 max-w-xl items-start gap-4 p-6">
        <SiDiscord size={36} />
        {needsVerification ? (
          <>
            <h1 class="page-title">Verify your Discord email</h1>
            <p>
              Verify your email in Discord settings, then try signing in again.
            </p>
          </>
        ) : (
          <>
            <h1 class="page-title">
              This email is linked to another Discord account
            </h1>
            <p>
              A different Discord account already uses this email on Birdflop.
              Sign in with your original Discord account to access your presets.
            </p>
            <p>
              Lost access? Open a private support ticket in the Birdflop Discord
              from the account you just used. Tell us you need account recovery.
              We’ll verify ownership before moving access.
            </p>
            <p class="text-lum-text-secondary text-sm">
              Never share passwords, login codes or tokens in a ticket.
            </p>
          </>
        )}
        <div class="flex flex-wrap items-center gap-2">
          <a
            href={discordLink}
            rel="noreferrer"
            class="lum-btn lum-bg-blue text-white"
          >
            <SiDiscord size={18} /> Open Birdflop Discord
          </a>
          <Link
            class="lum-btn"
            href="/profile/"
            onClick$={() => (paused.value = true)}
          >
            Try signing in again
          </Link>
        </div>
        {!needsVerification && !paused.value && (
          <div class="text-lum-text-secondary flex flex-wrap gap-2 text-sm">
            Opening Discord in {remaining.value} seconds.
            <button class="text-link" onClick$={() => (paused.value = true)}>
              Stay here
            </button>
          </div>
        )}
      </div>
    </section>
  );
});

export const head = generateHead({
  title: 'Recover your account - Birdflop',
  head: {
    meta: [
      { name: 'robots', content: 'noindex' },
      { name: 'referrer', content: 'no-referrer' },
    ],
  },
});

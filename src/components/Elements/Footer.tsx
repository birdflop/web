import { component$, useSignal, useVisibleTask$ } from '@qwik.dev/core';
import { SocialButtons, csroomLink, nonprofitLink } from './Nav';
import { inlineTranslate } from 'qwik-speak';
import { useRegion } from '~/routes/layout';
import { keepAdOptOutLinkIn } from '~/util/adOptOutLink';

export default component$(() => {
  const t = inlineTranslate();
  const region = useRegion();
  const adOptOutRef = useSignal<HTMLDivElement>();

  // oxlint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(
    ({ cleanup }) => {
      if (!region.value.adsenseAllowed || !adOptOutRef.value) return;
      cleanup(keepAdOptOutLinkIn(adOptOutRef.value));
    },
    { strategy: 'document-ready' }
  );

  return (
    <footer class="bg-lum-card-bg border-t-lum-border/10 text-lum-text-secondary relative mt-20 flex w-full items-center justify-center gap-10 border-t p-6 pb-20 text-sm">
      <div>
        <p>
          Birdflop is a registered 501(c)(3){' '}
          <a href={nonprofitLink} class="text-link">
            nonprofit organization
          </a>{' '}
          (EIN: 93-2401009). Learn more at{' '}
          <a href={nonprofitLink} class="text-link">
            birdflop.org
          </a>{' '}
          and{' '}
          <a href={csroomLink} class="text-link">
            csroom.org
          </a>
          .
          <br />
          By using this site, you agree to our{' '}
          <a href="/terms" class="text-link">
            {t('nav.termsofService@@Terms of Service')}
          </a>{' '}
          and{' '}
          <a href="/privacy" class="text-link">
            {t('nav.privacyPolicy@@Privacy Policy')}
          </a>
          .<br />
          Items marked with an asterisk (*) are a reminder that our{' '}
          {t('nav.termsofService@@Terms of Service')} apply.
        </p>
        {/* Google's "Do Not Sell or Share" link is moved here when it applies */}
        <div ref={adOptOutRef} />
      </div>
      <div class="flex flex-col items-end">
        <div class="mb-2 flex gap-1">
          <SocialButtons />
        </div>
        Copyright © {new Date().getFullYear()} Birdflop. All rights reserved.
      </div>
    </footer>
  );
});

import { Label } from '@luminescent/ui-qwik';
import { Slot, component$, useComputed$, useSignal } from '@qwik.dev/core';
import { Link, useNavigate } from '@qwik.dev/router';
import { parseReportLink } from '@birdflop/analyze';
import { reportPath } from '~/util/analysisLinks';
import Clipboard from 'lucide-icons-qwik/icons/Clipboard';
import Zap from 'lucide-icons-qwik/icons/Zap';
import { inlineTranslate } from 'qwik-speak';

export default component$(() => {
  const t = inlineTranslate();
  const navigate = useNavigate();
  const link = useSignal('');
  const report = useComputed$(() => parseReportLink(link.value));
  const redirect = useComputed$(() => {
    const parsed = report.value;
    return parsed && parsed !== 'spigot' ? reportPath(parsed) : '';
  });
  const error = useComputed$(() => {
    if (!link.value.trim() || redirect.value) return '';
    return report.value === 'spigot'
      ? 'Spigot timings have limited information. Please use a Spark profile or Paper Timings report.'
      : 'Enter a Spark profile or Paper Timings link.';
  });

  return (
    <section class="page-container">
      <h1 class="page-title">
        <Zap size={32} />
        {t('nav.resources.analyze.title@@Analyze')}
      </h1>
      <p class="page-intro">
        {t(
          'nav.resources.analyze.description@@Analyze a Spark Profile or Paper Timings and get possible optimizations'
        )}
      </p>

      <p>
        These are not magic values. Many of these settings have real
        consequences on your server's mechanics.
        <br />
        See{' '}
        <a
          href="https://eternity.community/index.php/paper-optimization/"
          class="text-link"
        >
          this guide
        </a>{' '}
        for detailed information on the functionality of each setting.
      </p>

      <Slot />

      <Label
        for="link"
        label={t(
          'analyze.pasteLink@@Paste the Spark profile or Paper timings link here'
        )}
      >
        <Clipboard q:slot="before-label" size={16} />
        <input
          class="lum-input mt-1 w-full"
          id="link"
          placeholder="https://spark.lucko.me/..."
          bind:value={link}
          aria-invalid={!!error.value}
          aria-describedby="analysis-link-status"
          onKeyDown$={async (event) => {
            if (event.key === 'Enter' && !event.isComposing && redirect.value) {
              await navigate(redirect.value);
            }
          }}
        />
      </Label>

      <p
        id="analysis-link-status"
        role="status"
        class="mt-3 text-red-400 empty:hidden"
      >
        {error.value}
      </p>
      {redirect.value && (
        <div class="mt-3 flex">
          <Link
            href={redirect.value}
            prefetch={false}
            class="lum-btn lum-bg-blue hover:lum-bg-blue"
          >
            Submit
          </Link>
        </div>
      )}

      <p class="my-12">
        {t(
          'analyze.linkDescription@@You can also copy the timings or profile id into a link'
        )}
        <br />
        <span class="text-lum-text-secondary wrap-anywhere">
          https://birdflop.com/resources/analyze/[id]
        </span>
        <br />
        Powered by{' '}
        <a href="https://github.com/birdflop/botflop" class="text-link">
          botflop
        </a>
      </p>
    </section>
  );
});

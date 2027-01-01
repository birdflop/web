import {
  $,
  component$,
  Signal,
  useContext,
  useSignal,
  useVisibleTask$,
} from '@qwik.dev/core';
import { useLocation } from '@qwik.dev/router';
import { inlineTranslate } from 'qwik-speak';
import { openItemsContext } from '~/routes/layout';
import birdThreeJS from '~/util/birdThreeJS';
import {
  birdStoreContext,
  hasSeenGuide,
  markGuideSeen,
  nextStep,
} from '~/util/flopbird';
import { flopbirdGuides } from '~/util/flopbirdGuides';

/** The bird himself. Rendered only while he's turned on. */
export const Flopbird = component$<{
  bubblesRef: Signal<HTMLDivElement | undefined>;
}>(({ bubblesRef }) => {
  const birdStore = useContext(birdStoreContext);
  const canvasRef = useSignal<HTMLCanvasElement>();
  const ringRef = useSignal<HTMLDivElement>();

  // The canvas has no size until he has loaded, so don't wait to see it.
  // oxlint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(
    ({ cleanup }) => {
      if (!canvasRef.value || !ringRef.value) return;
      cleanup(
        birdThreeJS({
          canvas: canvasRef.value,
          ring: ringRef.value,
          bubbles: () => bubblesRef.value,
          target: () => birdStore.guide?.steps[birdStore.step]?.id,
        })
      );
    },
    { strategy: 'document-ready' }
  );

  return (
    <div aria-hidden="true">
      <div
        ref={ringRef}
        hidden
        class="outline-lum-accent rounded-lum pointer-events-none fixed top-0 left-0 z-10 outline-3"
      />
      <canvas
        ref={canvasRef}
        width={0}
        height={0}
        // In front of the navigation bar, which he may have to stand on.
        class="pointer-events-none fixed top-0 left-0 z-50 blur-none"
      />
    </div>
  );
});

/** His speech bubble while he shows someone around a page. */
export const FlopbirdGuide = component$(() => {
  const t = inlineTranslate();
  const birdStore = useContext(birdStoreContext);
  const openItems = useContext(openItemsContext);
  const loc = useLocation();

  // Start the guide for this page, if it has one they haven't seen.
  // oxlint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(
    ({ track, cleanup }) => {
      const name = track(() => loc.url.pathname);
      cleanup(() => (birdStore.guide = undefined));
      const steps = flopbirdGuides[name];
      if (!steps || hasSeenGuide(name)) return;
      // Nothing to point at, such as a form that needs a login first.
      if (!steps.some(({ id }) => id && document.getElementById(id))) return;
      birdStore.step = 0;
      birdStore.guide = { name, steps };
    },
    { strategy: 'document-ready' }
  );

  const finish = $(() => {
    if (birdStore.guide) markGuideSeen(birdStore.guide.name);
    birdStore.guide = undefined;
  });

  const next = $(async () => {
    if (!birdStore.guide) return;
    const { steps } = birdStore.guide;
    const index = nextStep(
      steps,
      birdStore.step,
      (id) => !!document.getElementById(id)
    );
    if (index < 0) return finish();
    birdStore.step = index;

    const { id, openItem } = steps[index];
    if (openItem && !openItems.value.includes(openItem)) {
      // Phones show one section at a time, like the bar that switches them.
      const oneAtATime = window.matchMedia('(width < 40rem)').matches;
      openItems.value = oneAtATime
        ? [openItem]
        : [...openItems.value, openItem];
    }
    if (!id) return;
    // Sections take a moment to open.
    setTimeout(
      () => {
        const rect = document.getElementById(id)?.getBoundingClientRect();
        if (!rect) return;
        // Center it, but always leave room above for him and his bubble.
        const above = Math.max((window.innerHeight - rect.height) / 2, 240);
        window.scrollBy({ top: rect.top - above });
      },
      openItem ? 300 : 0
    );
  });

  const step = birdStore.guide?.steps[birdStore.step];
  if (!step) return null;
  const last = birdStore.step === (birdStore.guide?.steps.length ?? 0) - 1;

  return (
    <div
      class="lum-grad-bg-cyan/50 lum-card sm:rounded-lum animate-in fade-in slide-in-from-bottom-8 max-w-lg min-w-[min(21rem,calc(100vw-2rem))] gap-0 p-4 text-left backdrop-blur-xl duration-500"
      role="status"
    >
      <h5 class="section-title">Flopbird:</h5>
      <p>{step.description}</p>
      <div class="mt-2 flex flex-wrap items-center justify-end gap-2">
        {!last && (
          <button
            class="lum-btn lum-btn-p-1 lum-bg-transparent rounded-lum-2"
            onClick$={finish}
          >
            {t('nav.flopbird.skip@@Skip')}
          </button>
        )}
        <button
          class="lum-btn lum-bg-blue hover:lum-bg-blue lum-btn-p-1 rounded-lum-2"
          onClick$={next}
        >
          {last ? t('nav.flopbird.done@@Done') : t('nav.flopbird.next@@Next')}
        </button>
      </div>
    </div>
  );
});

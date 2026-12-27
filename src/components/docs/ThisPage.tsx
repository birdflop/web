import {
  $,
  component$,
  useOnDocument,
  useOnWindow,
  useSignal,
} from '@qwik.dev/core';
import { useContent, useDocumentHead } from '@qwik.dev/router';
import { docsDate } from '~/util/seo';
import AlertCircle from 'lucide-icons-qwik/icons/AlertCircle';
import Edit from 'lucide-icons-qwik/icons/Edit';
import Clock from 'lucide-icons-qwik/icons/Clock';
import User from 'lucide-icons-qwik/icons/User';

const formatDate = (value?: string) => {
  const date = docsDate(value);
  if (!date) return;
  return date.toLocaleDateString('en-US', {
    year: 'numeric',
    timeZone: 'UTC',
    month: 'long',
    day: 'numeric',
  });
};

export const OnThisPage = component$(
  ({ source, readOnly }: { source?: string; readOnly?: boolean }) => {
    const { headings } = useContent();
    const contentHeadings =
      headings?.filter((h) => h.level >= 2 && h.level <= 4) || [];
    const { frontmatter, meta } = useDocumentHead();
    const created = formatDate(frontmatter.date_created as string | undefined);
    const updated = formatDate(frontmatter.last_updated as string | undefined);
    const author = meta.find((m) => m.name === 'author')?.content;
    const activeId = useSignal<string>();
    const updateActive = $(() => {
      const atEnd =
        window.scrollY + window.innerHeight >=
        document.documentElement.scrollHeight - 1;
      const fragment = atEnd ? window.location.hash.slice(1) : '';
      for (let i = contentHeadings.length - 1; i >= 0; i--) {
        const { id } = contentHeadings[i];
        const heading = document.getElementById(id);
        if (!heading) continue;
        const { top } = heading.getBoundingClientRect();
        // A linked heading near the end may not reach the sticky navigation.
        if (top <= 184 || (id === fragment && top < window.innerHeight)) {
          activeId.value = id;
          return;
        }
      }
      activeId.value = undefined;
    });
    useOnDocument('scroll', updateActive);
    useOnWindow('hashchange', updateActive);

    return (
      <aside
        aria-label="Page information"
        class={{
          'markdown lum-card z-40 hidden overflow-y-auto overscroll-contain wrap-break-word': true,
          'lum-grad-bg-lum-card-bg/70 fixed inset-y-24 right-12 w-1/6 px-4 py-4 backdrop-blur-lg xl:flex':
            !readOnly,
          'sticky top-0 h-dvh w-1/4 rounded-none border-r-0 bg-transparent px-0 pt-14 pb-0 sm:flex sm:border-y-0 sm:px-6 sm:pt-20':
            readOnly,
        }}
      >
        {contentHeadings.length > 0 && (
          <>
            <h6 class="border-lum-border/25 border-b pb-3">On this page</h6>
            <div class="flex shrink-0 flex-col gap-2">
              {contentHeadings.map((h) => (
                <a
                  key={h.id}
                  href={`#${h.id}`}
                  onClick$={(event, link) => {
                    // Qwik can update the URL without scrolling or firing hashchange.
                    if (
                      !event.metaKey &&
                      !event.ctrlKey &&
                      !event.shiftKey &&
                      !event.altKey
                    )
                      activeId.value = link.hash.slice(1);
                  }}
                  aria-current={
                    activeId.value === h.id ? 'location' : undefined
                  }
                  class={{
                    'lum-btn lum-bg-transparent lum-btn-p-1 justify-start text-left whitespace-normal': true,
                    'text-lum-accent!': activeId.value === h.id,
                    'text-base font-medium': h.level === 2,
                    'text-sm': h.level >= 3,
                  }}
                >
                  {h.text}
                </a>
              ))}
            </div>
          </>
        )}
        {!readOnly && (
          <>
            <h6 class="border-lum-border/25 border-b py-3">More</h6>
            <div class="flex shrink-0 flex-col gap-2">
              {source && (
                <a
                  class="lum-btn lum-bg-transparent justify-start whitespace-normal"
                  href={`https://github.com/birdflop/web/edit/birdflop/src/routes${source}`}
                  rel="noopener"
                  target="_blank"
                >
                  <Edit size={20} class="shrink-0" />
                  <span>Edit this Page</span>
                </a>
              )}
              <a
                class="lum-btn lum-bg-transparent justify-start whitespace-normal"
                href="https://github.com/birdflop/web/issues/new/choose"
                rel="noopener"
                target="_blank"
              >
                <AlertCircle size={20} class="shrink-0" />
                <span>Create an issue</span>
              </a>
              {author && (
                <div class="text-lum-text-secondary flex items-center gap-2 text-sm">
                  <User size={18} class="shrink-0" />
                  <span>Created by {author}</span>
                </div>
              )}
              {created && (
                <div class="text-lum-text-secondary flex items-center gap-2 text-sm">
                  <Clock size={18} class="shrink-0" />
                  <span>
                    Created
                    <br />
                    {created}
                  </span>
                </div>
              )}
            </div>
          </>
        )}
        {updated && updated !== created && (
          <div class="text-lum-text-secondary flex items-center gap-2 text-sm">
            <Clock size={18} class="shrink-0" />
            <span>
              Last updated
              <br />
              {updated}
            </span>
          </div>
        )}
      </aside>
    );
  }
);

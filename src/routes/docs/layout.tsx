import { component$, Slot, useComputed$, useSignal } from '@qwik.dev/core';
import { routeLoader$, useLocation, type DocumentHead } from '@qwik.dev/router';
import { absoluteUrl, docsDate, jsonLdScript } from '~/util/seo';
import { DocsSidebar } from '~/components/docs/SideBar';
import { Breadcrumbs } from '~/components/docs/Breadcrumbs';
import Contributors from '~/components/docs/Contributors';
import { OnThisPage } from '~/components/docs/ThisPage';
import { buildMenu } from '~/util/docs';

type MDX = {
  title: string;
  description?: string;
  keywords?: string | string[];
  contributors?: string[];
  /** MM-DD-YYYY */
  date_created?: string;
  /** MM-DD-YYYY */
  last_updated?: string;
};

export type MarkdownItems = Record<string, MDX & { source?: string }>;

export const getMarkdownItems = async () => {
  const guides = import.meta.glob<{ frontmatter?: MDX }>(
    '/src/routes/docs/**/index.{md,mdx}'
  );
  const pages: MarkdownItems = {};
  await Promise.all(
    Object.entries(guides).map(async ([file, load]) => {
      const source = file.replace('/src/routes', '');
      if (source.startsWith('/docs/extras/')) return;
      const { frontmatter } = await load();
      if (!frontmatter) return;
      const path = source.replace(/index\.mdx?$/, '');
      pages[path] = {
        title: frontmatter.title,
        description: frontmatter.description,
        keywords: frontmatter.keywords,
        contributors: frontmatter.contributors,
        date_created: frontmatter.date_created,
        last_updated: frontmatter.last_updated,
        source,
      };
    })
  );
  return pages;
};

export const useMarkdownItems = routeLoader$(() => getMarkdownItems());

export default component$(() => {
  const sideMenuOpen = useSignal(false);
  const pages = useMarkdownItems();
  const items = useComputed$(() => buildMenu(pages.value));
  const { url } = useLocation();
  const pathname = url.pathname.replace(/\/?$/, '/');
  const page = pages.value[pathname];

  return (
    <div class="min-h-dvh pt-20 lg:pl-[calc(100%/6+3rem)] xl:pr-[calc(100%/6+3rem)]">
      <DocsSidebar
        key={pathname}
        sideMenuOpen={sideMenuOpen}
        items={items.value}
        pages={pages.value}
        pathname={pathname}
      />
      <Breadcrumbs
        key={pathname}
        sideMenuOpen={sideMenuOpen}
        items={items.value}
        pathname={pathname}
      />
      <main class="markdown mx-auto w-full max-w-4xl min-w-0 px-4 pt-24 pb-24 sm:px-6">
        <article class="docs-content min-w-0 wrap-break-word [&_h1]:scroll-mt-44! [&_h2]:scroll-mt-44! [&_h3]:scroll-mt-44! [&_h4]:scroll-mt-44! [&_pre]:max-w-full [&_pre]:overflow-x-auto">
          <h1 class="border-b border-gray-700 pb-4 text-center font-bold">
            {page?.title ?? 'Docs'}
          </h1>
          <Slot />
          <Contributors />
        </article>
      </main>
      <OnThisPage key={pathname} source={page?.source} />
    </div>
  );
});

// Runs after the page's own head. The router has already moved the
// frontmatter's title and description into the head by then.
export const head: DocumentHead = ({ head, url }) => {
  const { date_created, last_updated } = head.frontmatter as Partial<MDX>;
  const updated = docsDate(last_updated);
  if (!updated) return {};
  const description = head.meta.find((m) => m.name === 'description')?.content;
  return {
    meta: description
      ? [{ property: 'og:description', content: description }]
      : [],
    scripts: [
      jsonLdScript({
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: head.title,
        description,
        url: absoluteUrl(url.pathname),
        datePublished: docsDate(date_created)?.toISOString(),
        dateModified: updated.toISOString(),
        author: { '@type': 'Organization', name: 'Birdflop' },
        publisher: {
          '@type': 'Organization',
          name: 'Birdflop',
          url: absoluteUrl('/'),
        },
      }),
    ],
  };
};

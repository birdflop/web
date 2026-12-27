import { component$, Slot } from '@qwik.dev/core';
import { routeLoader$, useLocation, type DocumentHead } from '@qwik.dev/router';
import { absoluteUrl, docsDate, jsonLdScript } from '~/util/seo';
import { DocsSidebar } from '~/components/docs/SideBar';
import { Breadcrumbs } from '~/components/docs/Breadcrumbs';
import Contributors from '~/components/docs/Contributors';
import { OnThisPage } from '~/components/docs/ThisPage';

type MDX = {
  title: string;
  description?: string;
  contributors?: string[];
  /** MM-DD-YYYY */
  date_created?: string;
  /** MM-DD-YYYY */
  last_updated?: string;
};

export type MarkdownItems = Record<string, MDX>;

export const menuItemPriority: {
  [key: string]: number;
} = {
  Overview: 1,
  Guides: 2,
  Panel: 3,
  'Non Profit': 4,
  'Open Source': 5,
  Rgbirdflop: 6,
};

// Order of groups inside a section (e.g. under Guides). Unlisted items come
// after these, alphabetically.
export const subMenuItemPriority: {
  [key: string]: number;
} = {
  Hosting: 1,
  Minecraft: 2,
};

export const getMarkdownItems = async () => {
  const rawData = await Promise.all(
    Object.entries(
      import.meta.glob<{ frontmatter?: MDX }>('/src/routes/docs/**/*.{md,mdx}')
    ).map(async ([k, v]) => {
      return [
        k
          .replace('/src/routes', '')
          .replace('index.mdx', '')
          .replace('index.md', ''),
        await v(),
      ] as const;
    })
  );

  const markdownItems: MarkdownItems = {};
  rawData.forEach(([k, v]) => {
    // skip marksdown cheatsheet and extras
    if (k.includes('extras')) return;
    if (v.frontmatter) {
      markdownItems[k] = {
        title: v.frontmatter.title,
        description: v.frontmatter.description,
        contributors: v.frontmatter.contributors,
        date_created: v.frontmatter.date_created,
        last_updated: v.frontmatter.last_updated,
      };
    }
  });
  return markdownItems;
};

export const useMarkdownItems = routeLoader$(() => getMarkdownItems());

export default component$(() => {
  const markdownItems = useMarkdownItems();
  const { url } = useLocation();
  const currentPath = url.pathname;
  const currentItem = Object.entries(markdownItems.value).find(([k]) => {
    return currentPath == k;
  });
  const title = currentItem ? currentItem[1].title : 'Docs';
  return (
    <div class="flex min-h-dvh items-stretch gap-12 lg:pl-0 xl:gap-20 xl:pr-0">
      <DocsSidebar />
      <main class="markdown contents">
        <div class="mt-48 w-full min-w-48 sm:mt-30">
          <Breadcrumbs />
          <article class="px-4">
            <h1 class="border-b border-gray-700 pb-4 text-center font-bold">
              {title}
            </h1>
            <Slot />
            <Contributors />
          </article>
        </div>
        <OnThisPage />
      </main>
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

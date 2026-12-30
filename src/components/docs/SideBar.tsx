import {
  $,
  component$,
  type Signal,
  useOnDocument,
  useOnWindow,
  useSignal,
  useVisibleTask$,
} from '@qwik.dev/core';
import { Link } from '@qwik.dev/router';
import { Label } from '@luminescent/ui-qwik';
import Book from 'lucide-icons-qwik/icons/Book';
import Search from 'lucide-icons-qwik/icons/Search';
import { type MenuItem, searchGuides } from '~/util/docs';
import { MenuItems } from './Menuitems';
import type { MarkdownItems } from '~/routes/docs/layout';

interface SidebarProps {
  sideMenuOpen: Signal<boolean>;
  items: MenuItem[];
  pages: MarkdownItems;
  pathname: string;
}

export const DocsSidebar = component$(
  ({ sideMenuOpen, items, pages, pathname }: SidebarProps) => {
    const panel = useSignal<HTMLElement>();
    const query = useSignal('');
    const searching = !!query.value.trim();
    const results = searching ? searchGuides(pages, query.value) : [];
    const navigate = $(() => {
      sideMenuOpen.value = false;
      // Keep search links mounted until Qwik has handled the click.
      // The sidebar is keyed by path and resets on navigation.
      try {
        if (panel.value && !searching)
          sessionStorage.setItem('docs-sidebar', String(panel.value.scrollTop));
      } catch {
        // Navigation also works when storage is disabled.
      }
    });

    // oxlint-disable-next-line qwik/no-use-visible-task
    useVisibleTask$(() => {
      try {
        if (panel.value)
          panel.value.scrollTop =
            Number(sessionStorage.getItem('docs-sidebar')) || 0;
      } catch {
        // Storage is optional.
      }
    });
    useOnWindow(
      'resize',
      $(() => {
        if (window.innerWidth >= 1024) sideMenuOpen.value = false;
      })
    );
    useOnDocument(
      'click',
      $((event) => {
        if (!sideMenuOpen.value) return;
        if (
          !(
            event.target instanceof Element &&
            event.target.closest('#docs-sidebar, #docs-menu-toggle')
          )
        )
          sideMenuOpen.value = false;
      })
    );
    useOnDocument(
      'keydown',
      $((event) => {
        if (event.key === 'Escape' && sideMenuOpen.value) {
          sideMenuOpen.value = false;
          document.getElementById('docs-menu-toggle')?.focus();
        }
      })
    );

    return (
      <aside
        id="docs-sidebar"
        aria-label="Documentation"
        ref={panel}
        class={{
          'lum-card lum-grad-bg-lum-card-bg/70 fixed top-40 left-4 z-40 max-h-[calc(100dvh-15rem)] w-72 max-w-[calc(100vw-2rem)] gap-4 overflow-y-auto overscroll-contain p-4 backdrop-blur-lg sm:max-h-[calc(100dvh-11rem)] lg:inset-y-24 lg:left-12 lg:flex lg:max-h-none lg:w-1/6 lg:px-3 xl:px-5': true,
          hidden: !sideMenuOpen.value,
        }}
      >
        <div class="border-lum-border/25 hidden items-center gap-2 border-b pb-3 lg:flex">
          <Book size={20} class="shrink-0" />
          <h5 class="min-w-0 font-bold wrap-break-word">Documentation</h5>
        </div>
        <Label
          for="docs-search"
          class="sr-only"
          label="Search documentation"
          outerProps={{ class: 'relative' }}
        >
          <Search
            size={18}
            class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2"
          />
          <input
            id="docs-search"
            type="search"
            class="lum-input lum-btn-p-1 w-full min-w-0 pl-9!"
            placeholder="Search guides..."
            bind:value={query}
            aria-controls="docs-search-results"
          />
        </Label>
        <div id="docs-search-results">
          {searching ? (
            <div class="flex flex-col gap-2">
              <p role="status" class="text-lum-text-secondary text-sm">
                {results.length
                  ? `${results.length} ${results.length === 1 ? 'guide' : 'guides'} found`
                  : 'No guides found. Try another search.'}
              </p>
              {results.map(([href, item]) => (
                <Link
                  key={href}
                  href={href}
                  onClick$={navigate}
                  aria-current={href === pathname ? 'page' : undefined}
                  class="lum-btn lum-bg-transparent w-full flex-col items-start text-left wrap-break-word whitespace-normal"
                >
                  <span>{item.title}</span>
                  {item.description && (
                    <span class="text-lum-text-secondary text-xs">
                      {item.description}
                    </span>
                  )}
                </Link>
              ))}
            </div>
          ) : (
            <MenuItems items={items} pathname={pathname} onClick$={navigate} />
          )}
        </div>
      </aside>
    );
  }
);

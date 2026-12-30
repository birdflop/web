import {
  $,
  component$,
  type Signal,
  useOnDocument,
  useSignal,
} from '@qwik.dev/core';
import { Link } from '@qwik.dev/router';
import Book from 'lucide-icons-qwik/icons/Book';
import Home from 'lucide-icons-qwik/icons/Home';
import ChevronRight from 'lucide-icons-qwik/icons/ChevronRight';
import ChevronDown from 'lucide-icons-qwik/icons/ChevronDown';
import type { MenuItem } from '~/util/docs';
import { MenuItems } from './Menuitems';

interface BreadcrumbProps {
  items: MenuItem[];
  pathname: string;
  sideMenuOpen: Signal<boolean>;
}

export const Breadcrumbs = component$(
  ({ items, pathname, sideMenuOpen }: BreadcrumbProps) => {
    const opened = useSignal<number>();
    const nav = useSignal<HTMLElement>();
    const trail: { item: MenuItem; choices: MenuItem[] }[] = [
      {
        item: { text: 'Documentation', href: '/docs/', path: '/docs/' },
        choices: items,
      },
    ];
    let choices = items;
    while (choices.length) {
      const item = choices.find(
        (option) => option.path !== '/docs/' && pathname.startsWith(option.path)
      );
      if (!item) break;
      trail.push({ item, choices });
      choices = item.items ?? [];
    }
    const close = $(() => {
      opened.value = undefined;
    });
    useOnDocument(
      'pointerdown',
      $((event) => {
        if (
          opened.value !== undefined &&
          event.target instanceof Node &&
          event.target.isConnected &&
          !nav.value?.contains(event.target)
        )
          opened.value = undefined;
      })
    );
    return (
      <nav
        ref={nav}
        aria-label="Breadcrumb"
        class="lum-card lum-grad-bg-lum-card-bg/70 lum-btn-p-2 fixed top-24 left-4 z-50 w-fit max-w-[calc(100vw-2rem)] flex-row items-center gap-1 p-2 text-sm backdrop-blur-lg lg:left-[calc(100%/6+4rem)] lg:max-w-[calc(100%-100%/6-5rem)] xl:max-w-[calc(100%-100%/3-8rem)]"
        onKeyDown$={(event) => {
          if (event.key === 'Escape' && opened.value !== undefined) {
            document.getElementById(`docs-crumb-${opened.value}`)?.focus();
            opened.value = undefined;
          }
        }}
        onFocusOut$={(event) => {
          if (
            event.relatedTarget &&
            !nav.value?.contains(event.relatedTarget as Node)
          )
            opened.value = undefined;
        }}
      >
        <button
          id="docs-menu-toggle"
          type="button"
          aria-label="Toggle documentation menu"
          aria-expanded={sideMenuOpen.value}
          aria-controls="docs-sidebar"
          class="lum-btn lum-bg-transparent rounded-lum-1 shrink-0 p-2 lg:hidden"
          onClick$={() => {
            opened.value = undefined;
            sideMenuOpen.value = !sideMenuOpen.value;
          }}
        >
          <Book size={19} />
        </button>
        {trail.map(({ item, choices }, index) => (
          <div
            key={item.path}
            class={{
              'flex min-w-0 items-center gap-1': true,
              'shrink-0': index === 0,
              'hidden md:flex': index > 0 && index < trail.length - 1,
            }}
          >
            {index > 0 && (
              <ChevronRight size={16} class="shrink-0 text-gray-400" />
            )}
            {item.href && (
              <Link
                href={item.href}
                aria-label={index === 0 ? 'Documentation home' : undefined}
                aria-current={item.href === pathname ? 'page' : undefined}
                onClick$={close}
                class={{
                  'lum-btn rounded-lum-1 min-w-0 text-sm': true,
                  'lum-bg-transparent': item.href !== pathname,
                  'lum-grad-bg-lum-accent/30': item.href === pathname,
                }}
              >
                {index === 0 ? (
                  <Home size={19} />
                ) : (
                  <span class="truncate">{item.text}</span>
                )}
              </Link>
            )}
            <button
              id={`docs-crumb-${index}`}
              type="button"
              aria-label={
                index === 0
                  ? 'Browse documentation sections'
                  : `Navigate ${item.text}`
              }
              aria-expanded={opened.value === index}
              aria-controls={
                opened.value === index ? 'docs-choices' : undefined
              }
              class={{
                'lum-btn lum-bg-transparent rounded-lum-1 min-h-8 min-w-8 p-1': true,
                'shrink-0': !!item.href,
              }}
              onClick$={() => {
                sideMenuOpen.value = false;
                opened.value = opened.value === index ? undefined : index;
              }}
            >
              {!item.href && <span class="truncate">{item.text}</span>}
              <ChevronDown
                size={16}
                class={
                  opened.value === index ? 'shrink-0 rotate-180' : 'shrink-0'
                }
              />
            </button>
            {opened.value === index && (
              <div
                id="docs-choices"
                aria-labelledby={`docs-crumb-${index}`}
                class="lum-card lum-grad-bg-lum-card-bg absolute top-full left-0 mt-2 max-h-[min(24rem,60dvh)] w-80 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain p-2 shadow-xl"
              >
                <MenuItems items={choices} pathname={pathname} nested />
              </div>
            )}
          </div>
        ))}
      </nav>
    );
  }
);

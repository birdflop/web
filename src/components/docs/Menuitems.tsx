import { component$, type QRL, useSignal } from '@qwik.dev/core';
import { Link } from '@qwik.dev/router';
import { DropdownButton } from '@luminescent/ui-qwik';
import type { MenuItem } from '~/util/docs';

import { docsDate } from '~/util/seo';

const DAYS = 24 * 60 * 60 * 1000;

const renderUpdated = (updatedAt?: string) => {
  if (updatedAt) {
    const updateDate = docsDate(updatedAt);
    const isUpdated =
      updateDate && updateDate.getTime() + 14 * DAYS > new Date().getTime();

    if (isUpdated) {
      const formattedDate = updateDate.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });

      return (
        <div
          class="group absolute top-1/2 -left-2.5 h-2 w-2 -translate-y-1/2 rounded-full bg-blue-500"
          title={`Updated on ${formattedDate}`}
        >
          <span class="absolute top-0 left-4 z-50 hidden rounded bg-gray-800 px-2 py-1 text-xs whitespace-nowrap text-white group-hover:block">
            Updated on {formattedDate}
          </span>
        </div>
      );
    }
  }

  return null;
};

interface MenuProps {
  items: MenuItem[];
  pathname: string;
  onClick$?: QRL<() => void>;
  nested?: boolean;
}

export const MenuItems = component$(
  ({ items, pathname, onClick$, nested }: MenuProps) => (
    <div
      class={{
        'flex min-w-0 flex-col gap-1': true,
        'ml-1 border-l border-gray-200/20 pl-3': nested,
      }}
    >
      {items.map((item) => (
        <MenuEntry
          key={item.path}
          item={item}
          pathname={pathname}
          onClick$={onClick$}
          nested={nested}
        />
      ))}
    </div>
  )
);

const MenuEntry = component$(
  ({
    item,
    pathname,
    onClick$,
    nested,
  }: Omit<MenuProps, 'items'> & { item: MenuItem }) => {
    const current = item.href === pathname;
    const active = current || (!!item.items && pathname.startsWith(item.path));
    const open = useSignal(active);
    const classes = {
      'lum-btn lum-bg-transparent relative w-full min-w-0 justify-start text-left wrap-break-word whitespace-normal': true,
      'lum-btn-p-1 rounded-lum-1 text-sm': nested,
      'text-lum-accent!': active,
    };

    return item.items ? (
      <div>
        <DropdownButton
          class={classes}
          opened={open.value}
          onClick$={() => {
            open.value = !open.value;
          }}
        >
          {item.text}
        </DropdownButton>
        {open.value && (
          <>
            {item.href && (
              <Link
                href={item.href}
                onClick$={onClick$}
                class="lum-btn lum-bg-transparent text-sm"
                aria-current={current ? 'page' : undefined}
              >
                Overview
              </Link>
            )}
            <MenuItems
              items={item.items}
              pathname={pathname}
              onClick$={onClick$}
              nested
            />
          </>
        )}
      </div>
    ) : (
      <Link
        href={item.href}
        class={classes}
        onClick$={onClick$}
        aria-current={current ? 'page' : undefined}
      >
        {renderUpdated(item.lastUpdated)}
        <span class="min-w-0 flex-1">{item.text}</span>
        {current && (
          <span class="bg-lum-accent m-1 h-2 w-2 shrink-0 rounded-full" />
        )}
      </Link>
    );
  }
);

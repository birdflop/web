import type { MarkdownItems } from '~/routes/docs/layout';

export type MenuItem = {
  text: string;
  path: string;
  href?: string;
  lastUpdated?: string;
  items?: MenuItem[];
};

const label = (part: string) =>
  part
    .split(/[-_]/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');

export function buildMenu(pages: MarkdownItems): MenuItem[] {
  const root: MenuItem[] = [];
  for (const [path, page] of Object.entries(pages)) {
    const parts = path.split('/').filter(Boolean).slice(1);
    if (!parts.length) {
      root.push({
        text: page.title,
        path,
        href: path,
        lastUpdated: page.last_updated,
      });
      continue;
    }

    let items = root;
    let prefix = '/docs/';
    for (const [index, part] of parts.entries()) {
      prefix += part + '/';
      let item = items.find((entry) => entry.path === prefix);
      if (!item) {
        // Some sections are only folders. They can expand but have no link.
        const landing = pages[prefix];
        item = {
          text: landing?.title || label(part),
          path: prefix,
          href: landing ? prefix : undefined,
          lastUpdated: landing?.last_updated,
        };
        items.push(item);
      }
      if (index < parts.length - 1) items = item.items ??= [];
    }
  }

  const sort = (items: MenuItem[]) => {
    // Keep the existing guide order even when a page title changes.
    items.sort(
      (a, b) =>
        priority(a.path) - priority(b.path) || a.path.localeCompare(b.path)
    );
    for (const item of items) if (item.items) sort(item.items);
  };
  sort(root);
  return root;
}

const order = [
  '/docs/',
  '/docs/guides/',
  '/docs/panel/',
  '/docs/non_profit/',
  '/docs/open_source/',
  '/docs/rgbirdflop/',
  '/docs/guides/hosting/',
  '/docs/guides/minecraft/',
];
function priority(path: string) {
  const index = order.indexOf(path);
  return index === -1 ? order.length : index;
}

export function searchGuides(pages: MarkdownItems, query: string) {
  const terms = query.toLowerCase().trim().split(/\s+/);
  return Object.entries(pages)
    .filter(([path, page]) => {
      const text = [
        page.title,
        page.description,
        page.keywords,
        path,
        path.replace(/[-_]/g, ' '),
      ]
        .join(' ')
        .toLowerCase();
      return terms.every((term) => text.includes(term));
    })
    .sort(([, a], [, b]) => a.title.localeCompare(b.title));
}

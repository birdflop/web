import { absoluteUrl } from '~/util/seo';

export interface SitemapEntry {
  loc: string;
  priority: number;
  lastmod?: Date;
}

// Query-string URLs carry `&`, and listing slugs come from users.
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function createSitemap(entries: SitemapEntry[]) {
  return `
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.sitemaps.org/schemas/sitemap/0.9 http://www.sitemaps.org/schemas/sitemap/0.9/sitemap.xsd">
${entries
  .map(
    (entry) => `
    <url>
        <loc>${escapeXml(absoluteUrl(entry.loc))}</loc>${
          entry.lastmod && !Number.isNaN(entry.lastmod.getTime())
            ? `
        <lastmod>${entry.lastmod.toISOString()}</lastmod>`
            : ''
        }
        <priority>${entry.priority}</priority>
    </url>`
  )
  .join('')}
</urlset>`.trim();
}

// Tells IndexNow (Bing and others) which pages changed, so they are recrawled
// soon. Run it after a deploy: `vp run indexnow` sends every sitemap URL dated
// in the last 7 days; `vp run indexnow /plans/ /` sends the given paths too.
import { readdirSync } from 'node:fs';

const origin = 'https://birdflop.com';
const key = readdirSync('public')
  .find((f) => /^[0-9a-f]{32}\.txt$/.test(f))
  .slice(0, -4);

const sitemapRes = await fetch(`${origin}/sitemap.xml`);
if (!sitemapRes.ok) throw new Error(`sitemap: HTTP ${sitemapRes.status}`);
const sitemap = await sitemapRes.text();
const since = Date.now() - 7 * 24 * 60 * 60 * 1000;
const recent = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)]
  .map(([, url]) => ({
    loc: url.match(/<loc>(.*?)<\/loc>/)[1].replaceAll('&amp;', '&'),
    lastmod: Date.parse(url.match(/<lastmod>(.*?)<\/lastmod>/)?.[1] ?? ''),
  }))
  .filter((u) => u.lastmod >= since)
  .map((u) => u.loc);
const urlList = [
  ...new Set([
    ...process.argv.slice(2).map((p) => new URL(p, origin).href),
    ...recent,
  ]),
];

if (!urlList.length) {
  console.log('indexnow: nothing changed');
} else {
  const res = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({
      host: 'birdflop.com',
      key,
      keyLocation: `${origin}/${key}.txt`,
      urlList,
    }),
  });
  console.log(`indexnow: ${urlList.length} URLs, HTTP ${res.status}`);
  if (!res.ok) process.exitCode = 1;
}

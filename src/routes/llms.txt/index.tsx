import { type RequestHandler } from '@qwik.dev/router';
import { getMarkdownItems } from '~/routes/docs/layout';
import { getDB } from '~/util/db';
import { fromPrice, planNames, plans, ramOptions } from '~/util/plans';
import { absoluteUrl } from '~/util/seo';
import { serverTagCounts, type TagCount } from '~/util/serverlist/queries';

/** A plain-text map of the site for AI assistants (https://llmstxt.org). */
export const onGet: RequestHandler = async (ev) => {
  const docs = Object.entries(await getMarkdownItems()).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  let tags: TagCount[] = [];
  try {
    tags = await serverTagCounts(getDB());
  } catch (err) {
    // The rest of the file doesn't need the database.
    console.error('llms.txt: failed to load gamemodes:', err);
  }

  const text = `# Birdflop

> Minecraft server hosting from $${plans['EU Premium'].$PerGB}/GB of RAM a month, a free Minecraft server list, and free tools for server owners. Birdflop is a U.S. 501(c)(3) nonprofit (EIN 93-2401009) and returns excess profit to hosting clients as account credit.

## Minecraft hosting

${planNames
  .map((name) => {
    const plan = plans[name];
    const sizes = ramOptions(plan);
    return `- ${name}: ${plan.location}, ${sizes[0]}-${sizes.at(-1)} GB at $${plan.$PerGB}/GB a month, from $${fromPrice(plan)}/month. ${plan.features.slice(1).join(', ')}.`;
  })
  .join('\n')}

All plans are billed monthly and include 3 off-site backups, DDoS protection, a one-click modpack installer and a 3-day refund.

- [Plans and prices](${absoluteUrl('/plans/')})
- [Live node load](${absoluteUrl('/node-stats/')})

## Minecraft server list

Free to browse and free to list on. Ranked by player votes, which reset each month.

- [All servers](${absoluteUrl('/serverlist/')})
- [Add a server](${absoluteUrl('/serverlist/submit/')})
${tags.map((t) => `- [${t.tag} servers](${absoluteUrl(`/serverlist/?tag=${t.tag}`)}): ${t.count} listed`).join('\n')}

## Guides and docs

${docs
  .map(
    ([path, d]) =>
      `- [${d.title}](${absoluteUrl(path)})${d.description ? `: ${d.description}` : ''}`
  )
  .join('\n')}

## Free tools

- [All tools](${absoluteUrl('/resources/')}): RGB text generator, startup flags, MOTD designer, server status checker, spark profile analyzer, RAM planner and more
`;

  throw ev.send(
    new Response(text, {
      headers: {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'public, max-age=3600',
      },
    })
  );
};

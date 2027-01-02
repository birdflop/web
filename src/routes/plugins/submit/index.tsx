import { component$ } from '@qwik.dev/core';
import {
  Link,
  routeLoader$,
  type DocumentHead,
  type RequestHandler,
} from '@qwik.dev/router';
import ArrowLeft from 'lucide-icons-qwik/icons/ArrowLeft';
import Upload from 'lucide-icons-qwik/icons/Upload';
import PluginForm from '~/components/PluginRepo/PluginForm';
import { generateHead } from '~/root';
import { checkAdmin } from '~/routes/layout';
import { getDB, repoPlugins } from '~/util/db';
import { RESERVED_SLUGS } from '~/util/pluginRepo/query';

// Only admins can post plugins.
export const onRequest: RequestHandler = (event) => {
  if (!checkAdmin(event)) throw event.text(401, 'Unauthorized');
};

export const useTakenSlugs = routeLoader$(async () => {
  const rows = await getDB()
    .select({ slug: repoPlugins.slug })
    .from(repoPlugins);
  return [...RESERVED_SLUGS, ...rows.map(({ slug }) => slug)];
});

export default component$(() => {
  const takenSlugs = useTakenSlugs().value;
  return (
    <section class="page-container pb-16">
      <Link href="/plugins/" class="serverlist-back-link">
        <ArrowLeft size={16} />
        All plugins
      </Link>
      <h1 class="page-title mb-4">
        <Upload size={28} />
        Publish a plugin
      </h1>
      <PluginForm mode="create" takenSlugs={takenSlugs} />
    </section>
  );
});

export const head: DocumentHead = generateHead({
  title: 'Publish a Plugin - Birdflop',
  head: { meta: [{ name: 'robots', content: 'noindex' }] },
});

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
import { getDB } from '~/util/db';
import { getPlugins } from '~/util/pluginRepo/catalog';

// Only admins can post plugins.
export const onRequest: RequestHandler = (event) => {
  if (!checkAdmin(event)) throw event.text(401, 'Unauthorized');
};

export const useVersionPlugin = routeLoader$(async ({ params, error }) => {
  const [plugin] = await getPlugins(getDB(), { slug: params.slug });
  if (!plugin) throw error(404, 'Plugin not found');
  return plugin;
});

export default component$(() => {
  const plugin = useVersionPlugin().value;
  return (
    <section class="page-container pb-16">
      <Link href={`/plugins/${plugin.slug}/`} class="serverlist-back-link">
        <ArrowLeft size={16} />
        {plugin.name}
      </Link>
      <h1 class="page-title mb-4">
        <Upload size={28} />
        New version of {plugin.name}
      </h1>
      <PluginForm key={plugin.id} mode="version" plugin={plugin} />
    </section>
  );
});

export const head: DocumentHead = generateHead({
  title: 'New Version - Birdflop',
  head: { meta: [{ name: 'robots', content: 'noindex' }] },
});

import { component$ } from '@qwik.dev/core';
import {
  Link,
  routeLoader$,
  type DocumentHead,
  type RequestHandler,
} from '@qwik.dev/router';
import ArrowLeft from 'lucide-icons-qwik/icons/ArrowLeft';
import Pencil from 'lucide-icons-qwik/icons/Pencil';
import ForwardCompatibility from '~/components/PluginRepo/ForwardCompatibility';
import DeletePlugin from '~/components/PluginRepo/DeletePlugin';
import PluginForm from '~/components/PluginRepo/PluginForm';
import { generateHead } from '~/root';
import { checkAdmin } from '~/routes/layout';
import { getDB } from '~/util/db';
import { getPlugins } from '~/util/pluginRepo/catalog';

// Only admins can post plugins.
export const onRequest: RequestHandler = (event) => {
  if (!checkAdmin(event)) throw event.text(401, 'Unauthorized');
};

export const useEditPlugin = routeLoader$(async ({ params, error }) => {
  const [plugin] = await getPlugins(getDB(), { slug: params.slug });
  if (!plugin) throw error(404, 'Plugin not found');
  return plugin;
});

export default component$(() => {
  const plugin = useEditPlugin().value;
  return (
    <section class="page-container pb-16">
      <Link href={`/plugins/${plugin.slug}/`} class="serverlist-back-link">
        <ArrowLeft size={16} />
        {plugin.name}
      </Link>
      <h1 class="page-title mb-4">
        <Pencil size={28} />
        Edit {plugin.name}
      </h1>
      <PluginForm key={`form-${plugin.id}`} mode="edit" plugin={plugin} />
      <ForwardCompatibility key={`forward-${plugin.id}`} plugin={plugin} />
      <DeletePlugin
        key={`delete-${plugin.id}`}
        pluginId={plugin.id}
        versions={plugin.versions.map(({ id, number }) => ({ id, number }))}
      />
    </section>
  );
});

export const head: DocumentHead = generateHead({
  title: 'Edit Plugin - Birdflop',
  head: { meta: [{ name: 'robots', content: 'noindex' }] },
});

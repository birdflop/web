import { component$ } from '@qwik.dev/core';
import { Link } from '@qwik.dev/router';
import Blocks from 'lucide-icons-qwik/icons/Blocks';
import Pencil from 'lucide-icons-qwik/icons/Pencil';
import Upload from 'lucide-icons-qwik/icons/Upload';
import type { RepoPlugin } from '~/util/pluginRepo/types';
import RepoPluginCard from './RepoPluginCard';

interface MyPluginsProps {
  plugins: RepoPlugin[];
  /** Only admins can change plugins, even their own. */
  canEdit: boolean;
}

export default component$<MyPluginsProps>(({ plugins, canEdit }) => (
  <div class="mb-6">
    <h2 class="section-title scroll-mt-20" id="my-plugins">
      <Blocks size={30} />
      My Plugins
    </h2>
    <div class="grid grid-cols-1 gap-4">
      {plugins.map((plugin) => (
        <div key={plugin.id} class="flex flex-col gap-2">
          <RepoPluginCard plugin={plugin} />
          {canEdit && (
            <div class="flex flex-wrap justify-end gap-2 px-2">
              <Link
                href={`/plugins/${plugin.slug}/new-version/`}
                class="lum-btn lum-btn-p-1"
              >
                <Upload size={16} />
                New version
              </Link>
              <Link
                href={`/plugins/${plugin.slug}/edit/`}
                class="lum-btn lum-btn-p-1"
              >
                <Pencil size={16} />
                Edit
              </Link>
            </div>
          )}
        </div>
      ))}
    </div>
  </div>
));

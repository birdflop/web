import { component$ } from '@qwik.dev/core';
import { Link } from '@qwik.dev/router';
import type { TagCount } from '~/util/serverlist/queries';

/** Links to every gamemode with servers. */
export default component$<{ tags: TagCount[] }>(({ tags }) =>
  tags.length > 0 ? (
    <div class="serverlist-info">
      <h2>Browse by gamemode</h2>
      <ul class="flex flex-wrap gap-x-4 gap-y-1">
        {tags.map(({ tag, count }) => (
          <li key={tag}>
            <Link href={`/serverlist/?tag=${tag}`} class="text-link">
              {tag}
            </Link>{' '}
            ({count})
          </li>
        ))}
      </ul>
    </div>
  ) : null
);

import { component$, PropsOf } from '@qwik.dev/core';
import { Link } from '@qwik.dev/router';
import ServerCard from '~/components/ServerList/ServerCard';
import type { PublicServerWithVotes } from '~/util/serverlist/queries';
import type { ServerStatus } from '~/util/serverlist/status';

export interface FeaturedServer {
  server: PublicServerWithVotes;
  status: ServerStatus | null;
}

interface FeaturedServerAdProps extends PropsOf<'div'> {
  featured: FeaturedServer;
}

/**
 * A server list card shown in an ad position, labelled as featured, with a
 * line inviting server owners to list their own server and how the pick is
 * weighted.
 */
export default component$<FeaturedServerAdProps>(({ featured, ...props }) => (
  <div {...props} class={['serverlist-featured', props.class]}>
    <p class="serverlist-featured-header">
      <span class="serverlist-featured-label">Featured Server</span>
      <span>
        Add your server to our{' '}
        <Link href="/serverlist/submit" class="text-link">
          server list
        </Link>{' '}
        to give it the chance to be featured here.
      </span>
    </p>
    <ServerCard server={featured.server} status={featured.status} />
    <p class="serverlist-featured-cta">
      Chances are proportional to votes this month.
    </p>
  </div>
));

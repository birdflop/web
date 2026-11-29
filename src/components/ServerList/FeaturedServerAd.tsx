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
 * A server list card shown in an ad position, with a line inviting server
 * owners to list their own server.
 */
export default component$<FeaturedServerAdProps>(({ featured, ...props }) => (
  <div class={['serverlist-featured', props.class]}>
    <ServerCard server={featured.server} status={featured.status} />
    <p class="serverlist-featured-cta">
      <Link href="/serverlist/submit" class="text-link">
        Add your server to our server list
      </Link>{' '}
      to give it the chance to be featured here.
    </p>
  </div>
));

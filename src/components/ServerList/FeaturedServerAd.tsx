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
  <div class={['flex flex-col gap-1', props.class]}>
    <ServerCard server={featured.server} status={featured.status} />
    <p class="text-lum-text-secondary text-center text-xs">
      <Link href="/serverlist/submit" class="text-lum-accent hover:underline">
        Add your server to our server list
      </Link>{' '}
      to give it the chance to be featured here.
    </p>
  </div>
));

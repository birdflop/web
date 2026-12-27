import { component$ } from '@qwik.dev/core';
import { Link } from '@qwik.dev/router';
import type { TagCount } from '~/util/serverlist/queries';

/** Links to every gamemode with servers, and how the list works. */
export default component$<{ tags: TagCount[] }>(({ tags }) => (
  <div class="serverlist-info">
    {tags.length > 0 && (
      <>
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
      </>
    )}

    <h2>How are servers ranked?</h2>
    <p>
      By votes from players this month. Each player can vote for a server once
      every 24 hours, and the count starts again on the 1st, so new servers can
      reach the top. Servers that are offline go to the bottom until they are
      back. If an online server is sponsored, it is pinned first and labelled
      Sponsored.
    </p>

    <h2>How do I join a server?</h2>
    <p>
      Copy the address from its listing. In Java Edition, choose Multiplayer,
      then Add Server, and paste it. In Bedrock Edition, choose Play, then
      Servers, then Add Server, and enter the address and port. Check that the
      listing supports your edition and version first.
    </p>

    <h2>How do I add my server?</h2>
    <p>
      <Link href="/serverlist/submit/" class="text-link">
        Add it for free
      </Link>{' '}
      by logging in with Discord. It goes live immediately. To reward players
      who vote, connect Votifier with our{' '}
      <Link href="/docs/guides/minecraft/how_to_get_players/" class="text-link">
        guide to getting players
      </Link>
      .
    </p>
  </div>
));

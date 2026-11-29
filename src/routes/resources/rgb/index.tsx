import {
  component$,
  useContextProvider,
  useSignal,
  useStore,
} from '@qwik.dev/core';
import { defaultDescription, generateHead } from '~/root';
import { routeLoader$ } from '@qwik.dev/router';
import { getCookies, parseParams } from '~/util/dataUtils';
import { generateOutput, rgbDefaults } from '@birdflop/rgbirdflop';
import {
  previewStyleContext,
  Selection,
  selectionContext,
} from '~/components/rgbirdflop/Input';
import Palette from 'lucide-icons-qwik/icons/Palette';
import { inlineTranslate } from 'qwik-speak';
import RgbPreview from '~/components/rgbirdflop/RgbPreview';
import RGBirdflop, {
  rgbStoreContext,
  showAllGradientsContext,
} from '~/components/rgbirdflop/RGBirdflop';
import AllGradientsPreview from '~/components/rgbirdflop/AllGradientsPreview';

import { and, eq, gte, or, sql } from 'drizzle-orm';
import { getDB, servers, serverVotes, users } from '~/util/db';
import { loadPreset, type rgbPreset } from '~/util/rgb/presets';
import { slugify } from '~/util/serverlist/validation';
import { getRegion } from '~/util/region';
import { toPublicOwner, toPublicServer } from '~/util/serverlist/queries';
import { getStoredStatus } from '~/util/serverlist/status';
import type { FeaturedServer } from '~/components/ServerList/FeaturedServerAd';

// Test: show this server list card instead of the bottom banner ad to US
// visitors. Later this will be picked at random, weighted by monthly votes.
const FEATURED_SERVER_SLUG = 'acornmc';

export const useFeaturedServer = routeLoader$(
  async (event): Promise<FeaturedServer | null> => {
    if (getRegion(event).country !== 'US') return null;
    try {
      const db = getDB();
      if (!db) return null;
      const row = await db
        .select({ server: servers, owner: users })
        .from(servers)
        .where(eq(servers.slug, FEATURED_SERVER_SLUG))
        .leftJoin(users, eq(users.id, servers.ownerId))
        .get();
      if (!row) return null;

      const now = new Date();
      const monthStart = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
      );
      const [monthlyRow, totalRow, statuses] = await Promise.all([
        db
          .select({ count: sql<number>`COUNT(*)` })
          .from(serverVotes)
          .where(
            and(
              eq(serverVotes.serverId, row.server.id),
              gte(serverVotes.createdAt, monthStart)
            )
          )
          .get(),
        db
          .select({ count: sql<number>`COUNT(*)` })
          .from(serverVotes)
          .where(eq(serverVotes.serverId, row.server.id))
          .get(),
        // Stored status only: a live ping would slow down the RGB page.
        getStoredStatus(db, [row.server.id]),
      ]);

      return {
        server: {
          ...toPublicServer(row.server),
          owner: toPublicOwner(row.owner),
          monthlyVotes: Number(monthlyRow?.count ?? 0),
          totalVotes: Number(totalRow?.count ?? 0),
        },
        status: statuses[row.server.id] ?? null,
      };
    } catch (err) {
      console.error('Error fetching featured server for RGBirdflop:', err);
      return null;
    }
  }
);

export const useRGBCookies = routeLoader$(async ({ cookie, url }) => {
  const cookies = getCookies<Partial<typeof rgbDefaults>>(
    cookie,
    'rgb',
    url.searchParams
  );

  const serverParam =
    url.searchParams.get('s') || url.searchParams.get('server');
  if (serverParam) {
    try {
      const db = getDB();
      if (db) {
        const cleanParam = serverParam.trim();
        // links are generated as `?s=${slug}`; also accept a server name by
        // slugifying it, but only ever match slugs exactly
        const slugCandidate = slugify(cleanParam);
        const serverRow = await db
          .select({ name: servers.name, rgbPreset: servers.rgbPreset })
          .from(servers)
          .where(
            or(eq(servers.slug, cleanParam), eq(servers.slug, slugCandidate))
          )
          .get();

        if (serverRow) {
          let serverPreset: rgbPreset | null = null;
          if (serverRow.rgbPreset) {
            serverPreset =
              typeof serverRow.rgbPreset === 'string'
                ? loadPreset(serverRow.rgbPreset)
                : loadPreset(JSON.stringify(serverRow.rgbPreset));
          }

          if (!serverPreset) {
            serverPreset = { text: serverRow.name };
          } else if (!serverPreset.text) {
            serverPreset.text = serverRow.name;
          }

          // precedence: saved cookie < server preset < explicit URL params
          // (cookies.cookies already has the URL params merged over the cookie)
          const { params: urlParams } = parseParams(
            Object.fromEntries(url.searchParams.entries()),
            'rgb'
          );
          cookies.cookies = {
            ...cookies.cookies,
            ...serverPreset,
            ...urlParams,
          };
        }
      }
    } catch (err) {
      console.error('Error fetching server preset for RGBirdflop:', err);
    }
  }

  return cookies;
});

export default component$(() => {
  const t = inlineTranslate();
  const useCookiesValue = useRGBCookies().value;
  const { cookies: rgbCookies, errors } = useCookiesValue;
  const featuredServer = useFeaturedServer().value;

  const rgbStore = useStore(
    {
      ...structuredClone(rgbDefaults),
      ...rgbCookies,
    },
    { deep: true }
  );
  useContextProvider(rgbStoreContext, rgbStore);

  const selection = useSignal<Selection>();
  useContextProvider(selectionContext, selection);
  const previewStyle = useSignal('default');
  useContextProvider(previewStyleContext, previewStyle);
  const showAllGradients = useSignal(false);
  useContextProvider(showAllGradientsContext, showAllGradients);

  return (
    <RGBirdflop
      errors={errors}
      output={generateOutput(rgbStore)}
      featuredServer={featuredServer}
    >
      <h1 class="page-title" q:slot="header">
        <Palette size={32} />
        {t('nav.resources.hexGradient.title@@RGBirdflop')}
      </h1>
      <p class="text-lum-text-secondary mb-2" q:slot="header">
        {t(
          'nav.resources.hexGradient.description@@Hex gradient text generator, Powered by Birdflop, a 501(c)(3) nonprofit Minecraft host.'
        )}
      </p>

      {showAllGradients.value ? (
        <AllGradientsPreview
          q:slot="input"
          showSelection
          shadowLength={previewStyle.value == 'default' ? 4 : 2}
        />
      ) : (
        <RgbPreview
          q:slot="input"
          showSelection
          shadowLength={previewStyle.value == 'default' ? 4 : 2}
        />
      )}
    </RGBirdflop>
  );
});

export const head = generateHead({
  title: 'RGB Birdflop - Minecraft RGB Gradient Creator',
  description:
    'Hex gradient text generator. Developed by Birdflop. ' + defaultDescription,
});

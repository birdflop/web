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

import { eq, or } from 'drizzle-orm';
import { getDB, servers } from '~/util/db';
import { loadPreset, type rgbPreset } from '~/util/rgb/presets';
import { findMovedSlug } from '~/util/serverlist/slugs';
import { slugify } from '~/util/serverlist/validation';
import { getRegion } from '~/util/region';
import { pickServerByMonthlyVotes } from '~/util/serverlist/queries';
import type { FeaturedServer } from '~/components/ServerList/FeaturedServerAd';

// US visitors see a server list card instead of the bottom banner ad. The
// server is picked at random, weighted by its votes this month.
//
// Loaders default to serializationStrategy 'never': the value isn't sent with
// the page, so the client re-fetches it on first read, the server picks again,
// and the card swaps to a different server right after load. 'always' sends
// the server's pick with the page so the client keeps it.
export const useFeaturedServer = routeLoader$(
  async (event): Promise<FeaturedServer | null> => {
    if (getRegion(event).country !== 'US') return null;
    try {
      const db = getDB();
      if (!db) return null;
      return await pickServerByMonthlyVotes(db);
    } catch (err) {
      console.error('Error fetching featured server for RGBirdflop:', err);
      return null;
    }
  },
  { serializationStrategy: 'always' }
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
        const findBySlug = (...slugs: string[]) =>
          db
            .select({ name: servers.name, rgbPreset: servers.rgbPreset })
            .from(servers)
            .where(or(...slugs.map((slug) => eq(servers.slug, slug))))
            .get();
        let serverRow = await findBySlug(cleanParam, slugCandidate);
        if (!serverRow) {
          // the server may have been renamed since the link was shared
          const slug = await findMovedSlug(db, slugCandidate);
          if (slug) serverRow = await findBySlug(slug);
        }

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

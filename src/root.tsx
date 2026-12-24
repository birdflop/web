import { component$, isDev, useServerData } from '@qwik.dev/core';
import {
  DocumentHead,
  DocumentHeadValue,
  QwikRouterProvider,
  RouterOutlet,
} from '@qwik.dev/router';
import { RouterHead } from '~/components/Head';
import { useQwikSpeak } from 'qwik-speak';

import './global.css';
import { config } from '~/speak-config';
import { translationFn } from '~/speak-functions';
import { QwikPartytown } from '~/components/Partytown';

export default component$(() => {
  /**
   * The root of a QwikCity site always start with the <QwikCityProvider> component,
   * immediately followed by the document's <head> and <body>.
   *
   * Don't remove the `<head>` and `<body>` elements.
   */
  /**
   * Init Qwik Speak
   */
  useQwikSpeak({ config, translationFn });
  const serverDataUrl = useServerData<string>('url');
  const url = new URL(serverDataUrl || 'http://unknown');
  const isBirdflop =
    url.hostname === 'birdflop.com' || url.hostname === 'www.birdflop.com';

  return (
    <QwikRouterProvider>
      <head>
        <meta charset="utf-8" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <QwikPartytown forward={['dataLayer.push']} />
        <script
          async
          type="text/partytown"
          src="https://www.googletagmanager.com/gtag/js?id=AW-11483620641"
        />
        {isBirdflop ? (
          <>
            <script
              defer
              src="https://umami.bwmp.dev/script.js"
              data-website-id="49e1c025-20df-48d7-9da7-82f1c2ecff88"
              data-domains="birdflop.com,www.birdflop.com"
            />
            <script
              defer
              src="https://umami.bwmp.dev/recorder.js"
              data-website-id="49e1c025-20df-48d7-9da7-82f1c2ecff88"
            />
          </>
        ) : (
          <script
            defer
            src="https://umami.bwmp.dev/script.js"
            data-website-id="b68075e9-39d9-4401-9d8f-2d3e84d76ca5"
          />
        )}
        {!isDev && (
          <link
            rel="manifest"
            href={`${import.meta.env.BASE_URL}manifest.json`}
          />
        )}
        <RouterHead />
      </head>
      <body class="text-lum-text">
        <RouterOutlet />
      </body>
    </QwikRouterProvider>
  );
});

export const defaultDescription =
  'Minecraft server hosting from $2/GB on Ryzen 9 and NVMe: $8/mo for 4 GB, billed monthly, with backups, DDoS protection, one-click modpacks and a 3-day refund. Run by a nonprofit that pays profit back to clients.';

export function generateHead({
  title = 'Birdflop - Server Hosting & Resources',
  description = defaultDescription,
  image = 'https://birdflop.com/branding/icon.png',
  head = {},
}: {
  title?: string;
  description?: string;
  image?: string;
  head?: Partial<DocumentHeadValue>;
}): DocumentHead {
  return {
    ...head,
    title,
    meta: [
      {
        name: 'description',
        content: description,
      },
      {
        property: 'og:description',
        content: description,
      },
      {
        property: 'og:image',
        content: image.startsWith('/') ? `https://birdflop.com${image}` : image,
      },
      ...(head.meta ?? []),
    ],
    scripts: [...(head.scripts ?? [])],
  };
}

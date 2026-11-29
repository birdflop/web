import { component$ } from '@qwik.dev/core';
import { useDocumentHead, useLocation } from '@qwik.dev/router';

/**
 * The RouterHead component is placed inside of the document `<head>` element.
 */
export const RouterHead = component$(() => {
  const head = useDocumentHead();
  const loc = useLocation();

  return (
    <>
      <title>{`${head.title}`}</title>
      <meta content={`${head.title}`} property="og:title" />
      <meta content="#54a5da" name="theme-color" />
      <meta content="website" property="og:type" />
      <meta content="Birdflop" property="og:site_name" />
      <meta
        content={`${loc.url.origin}${loc.url.pathname}`}
        property="og:url"
      />
      <meta content="summary" name="twitter:card" />

      <link
        rel="preload"
        as="font"
        href="/fonts/MinecraftRegular.woff"
        crossOrigin="anonymous"
      />
      <link
        rel="preload"
        as="font"
        href="/fonts/MinecraftBold.woff"
        crossOrigin="anonymous"
      />
      <link
        rel="preload"
        as="font"
        href="/fonts/MinecraftItalic.woff"
        crossOrigin="anonymous"
      />
      <link
        rel="preload"
        as="font"
        href="/fonts/MinecraftBoldItalic.woff"
        crossOrigin="anonymous"
      />

      <link rel="canonical" href={`${loc.url.origin}${loc.url.pathname}`} />
      <link rel="icon" type="image/png" href="/branding/icon.svg" />
      <link rel="apple-touch-icon" href="/branding/apple-icon.png" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />

      {head.meta.map((m, i) => (
        <meta {...m} key={i} />
      ))}

      {head.links.map((l, i) => (
        <link {...l} key={i} />
      ))}

      {head.styles.map((s, i) => (
        <style {...s.props} key={i} dangerouslySetInnerHTML={s.style} />
      ))}

      {head.scripts.map((s, i) => (
        <script {...s.props} key={i} dangerouslySetInnerHTML={s.script} />
      ))}
    </>
  );
});

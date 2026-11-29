import {
  cloudflarePagesAdapter,
  type CloudflarePagesAdapterOptions,
} from "@qwik.dev/router/adapters/cloudflare-pages/vite";
import { extendConfig } from "@qwik.dev/router/vite";
import baseConfig from "../../vite.config.ts";

// Static generation writes dist/sitemap.xml listing only prerendered pages.
// Birdflop prerenders none, so that file was an empty <urlset>, and Cloudflare
// served it before the worker could run src/routes/sitemap.xml. Turn off just
// the generated file; `include` stays unset so the adapter keeps its defaults.
const ssg = { sitemapOutFile: null } as NonNullable<
  CloudflarePagesAdapterOptions["ssg"]
>;

export default extendConfig(baseConfig, () => {
  return {
    build: {
      ssr: true,
      rollupOptions: {
        input: ["src/entry.cloudflare-pages.tsx"],
      },
    },
    plugins: [cloudflarePagesAdapter({ ssg })],
  };
});

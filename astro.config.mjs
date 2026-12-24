// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import { cp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import market from './src/data/market.json' with { type: 'json' };

// News images are downloaded while pages render, which is after Astro has already copied public/
// into the site, so copy them across at the end of the build.
const copyNewsMedia = () => ({
  name: 'copy-news-media',
  hooks: {
    'astro:build:done': async ({ dir }) => {
      try {
        await cp('public/news-media', fileURLToPath(new URL('news-media', dir)), { recursive: true });
      } catch (e) {
        if (e?.code !== 'ENOENT') throw e; // no images this build
      }
    },
  },
});

// Paddock Market's pages exist only when it is switched on (src/data/market.json), and are in the menu and sitemap only when it is open to everyone.
const paddockMarket = () => ({
  name: 'paddock-market',
  hooks: {
    'astro:config:setup': ({ injectRoute }) => {
      if (market.mode !== 'off') injectRoute({ pattern: '/market/[...page]', entrypoint: './src/components/market/Page.astro', prerender: true });
    },
  },
});

// https://astro.build/config
export default defineConfig({
  site: 'https://afoleague.uk',
  integrations: [sitemap({ filter: (page) => !page.includes('/garage/upload') && (market.mode === 'open' || !page.includes('/market')) }), copyNewsMedia(), paddockMarket()],
  vite: {
    plugins: [tailwindcss()]
  }
});
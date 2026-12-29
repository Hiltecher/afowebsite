// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import { cp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import market from './src/data/market.json' with { type: 'json' };
import hub from './src/data/hub.json' with { type: 'json' };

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

// The Motorhome (src/data/hub.json) works the same way. Its demo, with the whole league in it, is only built while it is hidden, and on the preview of a branch.
const motorhome = () => ({
  name: 'motorhome',
  hooks: {
    'astro:config:setup': ({ injectRoute }) => {
      if (hub.mode === 'off') return;
      injectRoute({ pattern: '/motorhome', entrypoint: './src/components/hub/Page.astro', prerender: true });
      injectRoute({ pattern: '/paddock', entrypoint: './src/components/hub/PaddockPage.astro', prerender: true }); // Paddock Talk
      injectRoute({ pattern: '/motorhome/art.json', entrypoint: './src/components/hub/art.json.ts', prerender: true });
      if (hub.mode === 'hidden' || (process.env.CF_PAGES_BRANCH && process.env.CF_PAGES_BRANCH !== 'main')) injectRoute({ pattern: '/motorhome/demo.json', entrypoint: './src/components/hub/demo.json.ts', prerender: true }), injectRoute({ pattern: '/motorhome/demo-helmet.json', entrypoint: './src/components/hub/demo-helmet.json.ts', prerender: true });
    },
  },
});

// https://astro.build/config
export default defineConfig({
  site: 'https://afoleague.uk',
  integrations: [sitemap({ filter: (page) => !page.includes('/garage/upload') && (market.mode === 'open' || !page.includes('/market')) && (hub.mode === 'open' || !/\/(motorhome|paddock)\//.test(page)) }), copyNewsMedia(), paddockMarket(), motorhome()],
  vite: {
    plugins: [tailwindcss()]
  }
});
// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';
import sitemap from '@astrojs/sitemap';
import { cp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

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

// https://astro.build/config
export default defineConfig({
  site: 'https://afoleague.uk',
  integrations: [sitemap({ filter: (page) => !page.includes('/garage/upload') }), copyNewsMedia()],
  vite: {
    plugins: [tailwindcss()]
  }
});
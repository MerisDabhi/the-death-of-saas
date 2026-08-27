// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import tailwind from '@astrojs/tailwind';
import sitemap from '@astrojs/sitemap';

// https://astro.build/config
export default defineConfig({
  site: 'https://thedeathofsaas.com',
  integrations: [
    react(),
    tailwind({ applyBaseStyles: false }),
    // /og/* are images, not pages
    sitemap({ filter: (page) => !page.includes('/og') }),
  ],
});

// @ts-check
import { defineConfig } from 'astro/config';

import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import cloudflare from '@astrojs/cloudflare';
import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://kchcnigeria.org',
  output: 'server',
  adapter: cloudflare({ imageService: 'passthrough' }),
  session: false,
  // Event and gallery pages use preview-only content until KCHC approves public records.
  integrations: [react(), sitemap({ filter: (page) => !page.includes('/admin') && !page.includes('/events/') && !page.includes('/gallery/') })],

  vite: {
    plugins: [tailwindcss()]
  }
});

import { defineConfig } from 'astro/config';
import preact from '@astrojs/preact';

// SITE_URL / BASE_PATH are filled in automatically by the GitHub Pages workflow
// (.github/workflows/deploy.yml). With a custom domain the base path is just "/".
export default defineConfig({
  site: process.env.SITE_URL || 'https://madebyvinny.com',
  base: process.env.BASE_PATH || '/',
  integrations: [preact()],
  image: {
    responsiveStyles: false,
  },
});

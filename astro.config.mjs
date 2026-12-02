import { defineConfig } from 'astro/config';

// https://docs.astro.build/en/reference/configuration-reference/
export default defineConfig({
  // Set this to your real domain once you have it, e.g. 'https://madebyvinny.com'
  site: 'https://madebyvinny.com',
  image: {
    // Large phone photos are fine — Astro resizes/compresses them at build time.
    responsiveStyles: false,
  },
});

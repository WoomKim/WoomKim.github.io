import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

// On GitHub, the deploy workflow fills these in from the repository's Pages settings,
// so the same code works at name.github.io, name.github.io/repo and on your own domain.
export default defineConfig({
  site: process.env.SITE_URL || 'http://localhost:4321',
  base: process.env.BASE_PATH || '/',
  trailingSlash: 'always',
  integrations: [sitemap()],
});

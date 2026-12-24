import { defineConfig } from 'cf/config';

export default defineConfig({
  worker: {
    name: 'jexos',
    compatibilityDate: '2026-12-23',
    assets: {
      notFoundHandling: '404-page',
    },
    domains: ['jexos.io'],
  },
});

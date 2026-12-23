import { createRequire } from 'node:module';
import { defineConfig, sessionDrivers } from 'astro/config';
import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import { unified } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

import cloudflare from '@astrojs/cloudflare';

const require = createRequire(import.meta.url);
const shikiThemes = require('./src/marrowstone/tokens/shiki-themes.json');

export default defineConfig({
  site: 'https://jexos.io',

  // Keep HTML-style whitespace; the Astro 7 default ('jsx') drops spaces between inline elements.
  compressHTML: true,

  integrations: [
    react(),
    mdx(),
  ],

  markdown: {
    processor: unified({
      remarkPlugins: [remarkMath],
      rehypePlugins: [rehypeKatex],
    }),
    shikiConfig: {
      themes: {
        light: shikiThemes['marrowstone-daylight'],
        dark: shikiThemes['marrowstone-subterranean'],
      },
      wrap: false,
    },
  },

  // Fully static site: no Cloudflare Images or KV session bindings needed.
  adapter: cloudflare({ imageService: 'passthrough', prerenderEnvironment: 'node' }),
  session: { driver: sessionDrivers.lruCache() },
});

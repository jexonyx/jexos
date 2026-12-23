import { createRequire } from 'node:module';
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import mdx from '@astrojs/mdx';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';

const require = createRequire(import.meta.url);
const shikiThemes = require('./src/marrowstone/tokens/shiki-themes.json');

export default defineConfig({
  site: 'https://jexos.io',
  integrations: [
    react(),
    mdx({
      remarkPlugins: [remarkMath],
      rehypePlugins: [rehypeKatex],
    }),
  ],
  markdown: {
    remarkPlugins: [remarkMath],
    rehypePlugins: [rehypeKatex],
    shikiConfig: {
      themes: {
        light: shikiThemes['marrowstone-daylight'],
        dark: shikiThemes['marrowstone-subterranean'],
      },
      wrap: false,
    },
  },
});

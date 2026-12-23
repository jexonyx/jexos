import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const monographs = defineCollection({
  loader: glob({
    pattern: '**/*.mdx',
    base: './src/content/monographs',
  }),
  schema: z.object({
    idCode: z.string(),
    title: z.string(),
    subtitle: z.string(),
    pubDate: z.coerce.date(),
    status: z.enum(['PUBLISHED', 'DRAFT', 'WORKING_SPEC']).default('PUBLISHED'),
    readTime: z.string().default('6 MIN'),
    domain: z.string().default('SYSTEMS ARCHITECTURE'),
    tags: z.array(z.string()).default([]),
    featured: z.boolean().default(false),
    interactiveFallbackNote: z
      .string()
      .default(
        'Interactive chambers, proof slabs, and topology trees render with archival static fallbacks on the web edition.'
      ),
  }),
});

export const collections = { monographs };

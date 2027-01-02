import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';
import { REGISTER_SLUGS } from './data/registers';

const registerEnum = z.enum(REGISTER_SLUGS);

const sequencePlacementSchema = z.object({
  slug: z.string().min(1),
  order: z.number().int().positive(),
});

const crossRefSchema = z.union([
  z.string().min(1),
  z.object({
    slug: z.string().min(1),
    note: z.string().optional(),
  }),
]);

const monographs = defineCollection({
  loader: glob({
    pattern: '**/*.mdx',
    base: './src/content/monographs',
  }),
  schema: z.object({
    idCode: z.string().regex(/^MONO-\d{3}$/, 'idCode must match MONO-NNN'),
    title: z.string(),
    subtitle: z.string(),
    pubDate: z.coerce.date(),
    status: z.enum(['PUBLISHED', 'DRAFT', 'WORKING_SPEC']).default('PUBLISHED'),
    readTime: z.string().default('6 MIN'),
    register: registerEnum,
    domain: z.string().optional(),
    sequence: sequencePlacementSchema.optional(),
    crossRefs: z.array(crossRefSchema).default([]),
    tags: z.array(z.string()).default([]),
    featured: z.boolean().default(false),
    interactiveFallbackNote: z
      .string()
      .default(
        'Interactive chambers, proof slabs, and topology trees render with archival static fallbacks on the web edition.'
      ),
  }),
});

const sequenceSlotSchema = z.object({
  order: z.number().int().positive(),
  label: z.string().min(1),
  slug: z.string().min(1).optional(),
  title: z.string().min(1),
  register: registerEnum,
  status: z.enum(['PUBLISHED', 'FORTHCOMING', 'PLANNED']),
});

const sequences = defineCollection({
  loader: glob({
    pattern: '**/*.json',
    base: './src/content/sequences',
  }),
  schema: z.object({
    idCode: z.string().regex(/^SEQ-\d{2}$/, 'idCode must match SEQ-NN'),
    title: z.string(),
    subtitle: z.string(),
    abstract: z.string(),
    status: z.enum(['ACTIVE', 'COMPLETE', 'FORTHCOMING', 'DRAFT']).default('ACTIVE'),
    slots: z.array(sequenceSlotSchema).min(1),
  }),
});

const dispatches = defineCollection({
  loader: glob({
    pattern: '**/*.mdx',
    base: './src/content/dispatches',
  }),
  schema: z.object({
    idCode: z.string().regex(/^DSP-\d{3}$/, 'idCode must match DSP-NNN'),
    title: z.string(),
    pubDate: z.coerce.date(),
    status: z.enum(['PUBLISHED', 'DRAFT']).default('PUBLISHED'),
    register: registerEnum,
    sequence: z
      .union([
        z.string().min(1),
        z.object({
          slug: z.string().min(1),
          order: z.number().int().positive().optional(),
        }),
      ])
      .optional(),
    tags: z.array(z.string()).default([]),
    href: z.string().optional(),
  }),
});

export const collections = { monographs, sequences, dispatches };

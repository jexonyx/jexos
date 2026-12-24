import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import type { APIContext } from 'astro';

export async function GET(context: APIContext) {
  const monographs = (await getCollection('monographs'))
    .filter((post) => post.data.status !== 'DRAFT')
    .sort((a, b) => b.data.pubDate.getTime() - a.data.pubDate.getTime());

  return rss({
    title: 'JEXOS — Monographs',
    description:
      'Long-form technical and philosophical monographs on AI stewardship, deterministic containment, and systems architecture.',
    site: context.site ?? 'https://jexos.io',
    stylesheet: '/rss.xsl',
    items: monographs.map((post) => {
      const slug = post.id.replace(/\.mdx?$/, '');
      return {
        title: `${post.data.idCode} — ${post.data.title}`,
        pubDate: post.data.pubDate,
        description: `${post.data.subtitle} [Static fallback note: ${post.data.interactiveFallbackNote}]`,
        link: `/monographs/${slug}/`,
        categories: post.data.tags,
      };
    }),
  });
}

import rss from '@astrojs/rss';
import { getCollection } from 'astro:content';
import type { APIContext } from 'astro';

export async function GET(context: APIContext) {
  const monographs = (await getCollection('monographs')).sort(
    (a, b) => b.data.pubDate.getTime() - a.data.pubDate.getTime()
  );

  return rss({
    title: 'Marrowstone — Technical Monographs',
    description:
      'Applied AI architecture, deterministic containment harnesses, and systems engineering monographs.',
    site: context.site ?? 'https://marrowstone.dev',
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

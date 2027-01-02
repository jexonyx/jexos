import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getRegister } from '../data/registers';
import { entrySlug, getPublishedMonographs } from '../lib/archive';

export async function GET(context: APIContext) {
  const monographs = (await getPublishedMonographs()).filter(
    (post) => post.data.status !== 'DRAFT'
  );

  return rss({
    title: 'JEXOS — Monographs',
    description:
      'Long-form technical and epistemic monographs organized across orthogonal Registers and Sequences.',
    site: context.site ?? 'https://jexos.io',
    stylesheet: '/rss.xsl',
    items: monographs.map((post) => {
      const slug = entrySlug(post);
      const register = getRegister(post.data.register);
      const categories = Array.from(new Set([register.name, ...post.data.tags]));
      return {
        title: `${post.data.idCode} — ${post.data.title}`,
        pubDate: post.data.pubDate,
        description: `${post.data.subtitle} [Register: ${register.name} (${register.label})] [Static fallback note: ${post.data.interactiveFallbackNote}]`,
        link: `/monographs/${slug}/`,
        categories,
      };
    }),
  });
}

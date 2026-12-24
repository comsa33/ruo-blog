import type { MetadataRoute } from 'next';
import { getAvailableLangs, getPosts } from '@/lib/posts';
import { site, LANGS } from '@/lib/site';

export const dynamic = 'force-static';

/** Tells Search the two translations are one page, here as well as in <head>. */
const alternates = (langs: readonly string[], path = '') => ({
  languages: Object.fromEntries(langs.map((l) => [l, `${site.url}/${l}${path}`])),
});

export default function sitemap(): MetadataRoute.Sitemap {
  const entries: MetadataRoute.Sitemap = LANGS.map((lang) => ({
    url: `${site.url}/${lang}`,
    changeFrequency: 'weekly',
    priority: 1,
    alternates: alternates(LANGS),
  }));

  for (const lang of LANGS) {
    for (const post of getPosts(lang)) {
      entries.push({
        url: `${site.url}/${lang}/${post.slug}`,
        lastModified: post.date,
        changeFrequency: 'monthly',
        priority: 0.8,
        alternates: alternates(getAvailableLangs(post.slug), `/${post.slug}`),
      });
    }
  }
  return entries;
}

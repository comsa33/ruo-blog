import { getPosts } from './posts';
import { feedPath, site, type Lang } from './site';

const escape = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The RSS document for one language. */
export function feed(lang: Lang): Response {
  const items = getPosts(lang)
    .map(
      (p) => `    <item>
      <title>${escape(p.title)}</title>
      <link>${site.url}/${lang}/${p.slug}</link>
      <guid isPermaLink="true">${site.url}/${lang}/${p.slug}</guid>
      <description>${escape(p.description)}</description>
${[p.topic, ...p.tags]
  .filter(Boolean)
  .map((c) => `      <category>${escape(c)}</category>`)
  .join('\n')}
      <pubDate>${new Date(`${p.date}T00:00:00Z`).toUTCString()}</pubDate>
    </item>`,
    )
    .join('\n');

  const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escape(site.title[lang])}</title>
    <link>${site.url}/${lang}</link>
    <description>${escape(site.description[lang])}</description>
    <language>${lang}</language>
    <atom:link href="${site.url}${feedPath(lang)}" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>`;

  return new Response(xml, {
    headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' },
  });
}

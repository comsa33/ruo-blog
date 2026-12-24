import { Fragment } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { getPosts } from '@/lib/posts';
import { PostList } from '@/components/PostList';
import { feedPath, site, t, LANGS, START_HERE, type Lang } from '@/lib/site';
import styles from './page.module.css';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: Lang }>;
}): Promise<Metadata> {
  const { lang } = await params;
  return {
    title: site.title[lang],
    description: site.description[lang],
    alternates: {
      canonical: `/${lang}`,
      // Next replaces `alternates` whole rather than merging it with the
      // layout's, so the feed has to be named on every page that sets one.
      types: { 'application/rss+xml': `${site.url}${feedPath(lang)}` },
      languages: {
        ...Object.fromEntries(LANGS.map((l) => [l, `${site.url}/${l}`])),
        // Whoever matches neither gets the Korean index, which is what `/`
        // redirects to as well.
        'x-default': `${site.url}/ko`,
      },
    },
    openGraph: {
      type: 'website',
      title: site.title[lang],
      description: site.description[lang],
      siteName: site.title[lang],
      locale: lang === 'ko' ? 'ko_KR' : 'en_US',
      url: `${site.url}/${lang}`,
    },
  };
}

/**
 * Blog + Person for the index. The Person node is what ties the posts to an
 * identity a model can resolve — without `sameAs` the author is just a string
 * and nothing connects it to the portfolio or the code.
 */
function blogSchema(lang: Lang, posts: { slug: string; title: string; date: string }[]) {
  const author = {
    '@type': 'Person',
    name: lang === 'ko' ? site.authorKo : site.author,
    alternateName: lang === 'ko' ? site.author : site.authorKo,
    url: site.portfolio,
    sameAs: [site.portfolio, site.github],
    jobTitle: lang === 'ko' ? 'AI 엔지니어' : 'AI Engineer',
  };

  return {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: site.title[lang],
    description: site.description[lang],
    url: `${site.url}/${lang}`,
    inLanguage: lang === 'ko' ? 'ko-KR' : 'en',
    author,
    publisher: author,
    blogPost: posts.map((post) => ({
      '@type': 'BlogPosting',
      headline: post.title,
      datePublished: post.date,
      url: `${site.url}/${lang}/${post.slug}`,
    })),
  };
}

/**
 * The hero arrives a word at a time. Each word is its own `.rise`, so the
 * house entrance runs unchanged, just closer together — the hero sets
 * `--stagger` for that. Korean breaks at spaces anyway (keep-all), so a word
 * is a real unit here, and inline-block keeps one from wrapping mid-way.
 */
function Words({ text, from }: { text: string; from: number }) {
  return text.split(' ').map((word, i) => (
    <Fragment key={i}>
      {i > 0 && ' '}
      <span className={`${styles.word} rise`} style={{ '--i': from + i } as React.CSSProperties}>
        {word}
      </span>
    </Fragment>
  ));
}

export default async function IndexPage({ params }: { params: Promise<{ lang: Lang }> }) {
  const { lang } = await params;
  const posts = getPosts(lang);
  const start = START_HERE.flatMap(({ slug, why }) =>
    posts.filter((p) => p.slug === slug).map((post) => ({ post, why: why[lang] })),
  );

  return (
    <main id="content" className={styles.main}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(blogSchema(lang, posts)) }}
      />
      <section className={styles.hero} style={{ '--stagger': '40ms' } as React.CSSProperties}>
        <h1 className={styles.title}>
          <Words text={site.title[lang]} from={0} />
        </h1>
        <p className={styles.subtitle}>
          <Words text={site.description[lang]} from={site.title[lang].split(' ').length} />
        </p>
      </section>

      {start.length > 0 && (
        <nav
          className={`${styles.start} rise`}
          style={{ '--i': 2 } as React.CSSProperties}
          aria-label={t.startHere[lang]}
        >
          <p className={styles.startLabel}>{t.startHere[lang]}</p>
          <ul className={styles.startList}>
            {start.map(({ post, why }) => (
              <li key={post.slug}>
                <Link href={`/${lang}/${post.slug}`} className={styles.startLink}>
                  <span className={styles.startTitle}>{post.title}</span>
                  <span className={styles.startWhy}>{why}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}

      <section className={styles.section}>
        {posts.length ? (
          <PostList posts={posts} lang={lang} />
        ) : (
          <p className={styles.empty}>{t.empty[lang]}</p>
        )}
      </section>
    </main>
  );
}

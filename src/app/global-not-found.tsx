import type { Metadata } from 'next';
import Link from 'next/link';
import { HeadAssets } from '@/components/HeadAssets';
import { formatDate, getPosts } from '@/lib/posts';
import { site, t, LANGS, type Lang } from '@/lib/site';
import './globals.css';
import styles from './global-not-found.module.css';

export const metadata: Metadata = {
  title: `404 — ${site.author}`,
  robots: { index: false },
};

const COPY: Record<Lang, string> = {
  ko: '이 주소에는 글이 없습니다.',
  en: 'There is nothing at this address.',
};

/**
 * One page for every address that matches nothing. It is prerendered once, so
 * it cannot know which language was asked for, and says it in both.
 */
export default function NotFound() {
  return (
    <html lang="ko-KR" suppressHydrationWarning>
      <head>
        <HeadAssets />
      </head>
      <body>
        <main className={`sheet ${styles.main}`}>
          <div className={styles.inner}>
            <p className={styles.code}>404</p>
            {LANGS.map((lang) => (
              <section key={lang} lang={lang} className={styles.section}>
                <h1 className={styles.title}>{COPY[lang]}</h1>
                <ul className={styles.list}>
                  {getPosts(lang)
                    .slice(0, 3)
                    .map((post) => (
                      <li key={post.slug}>
                        <Link href={`/${lang}/${post.slug}`} className={styles.row}>
                          <span>{post.title}</span>
                          <span className={styles.date}>{formatDate(post.date, lang)}</span>
                        </Link>
                      </li>
                    ))}
                </ul>
                <Link href={`/${lang}`} className={styles.back}>
                  ← {t.backToIndex[lang]}
                </Link>
              </section>
            ))}
          </div>
        </main>
      </body>
    </html>
  );
}

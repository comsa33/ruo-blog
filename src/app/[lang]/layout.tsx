import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import { Header } from '@/components/Header';
import { SiteFooter } from '@/components/SiteFooter';
import { HeadAssets } from '@/components/HeadAssets';
import { site, t, LANGS, type Lang } from '@/lib/site';
import '../globals.css';

export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

/**
 * Only the two languages exist. Without this a segment like `/fr` is treated
 * as a page to render, and the index crashes on `site.title.fr` before this
 * layout's notFound() runs — a 500 where Search should see a 404.
 */
export const dynamicParams = false;

/** The browser's own chrome takes the page's grey, in either scheme. */
export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fcfcfc' },
    { media: '(prefers-color-scheme: dark)', color: '#0d0d0d' },
  ],
};

/**
 * This is the root layout, and it sits under `[lang]` rather than at the top
 * of `app/` for one reason: `<html lang>` has to say which language the page
 * is written in, and only a layout inside the language segment knows that.
 * With a single root layout above it, every English page claimed `lang="ko"`,
 * which told Search the two translations were the same language and left the
 * hreflang pair looking like duplicates of each other.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const requested = (await params).lang as Lang;
  // An unknown segment still reaches generateMetadata before the layout gets
  // to call notFound(), so fall back rather than index into site.title with it.
  const lang = LANGS.includes(requested) ? requested : 'ko';
  return {
    metadataBase: new URL(site.url),
    title: { default: site.title[lang], template: `%s — ${site.author}` },
    description: site.description[lang],
    authors: [{ name: site.author, url: site.portfolio }],
    robots: { index: true, follow: true },
    /**
     * Search console ownership. Google is verified by the static file in
     * `public/`, so only Naver needs a tag — its downloadable HTML file was
     * never saved, and the tag is the same check by another route.
     */
    verification: {
      other: { 'naver-site-verification': '94cacbe4676230a74e45d04984e7e8137bae023f' },
    },
  };
}

/**
 * Decide before first paint whether the index opens with the axis intro, so
 * the page is never shown and then covered. See IntroLines.
 */
const introScript = `
(function () {
  try {
    if (!/^\\/(ko|en)\\/?$/.test(location.pathname)) return;
    if (location.search || location.hash) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (sessionStorage.getItem('intro')) return;
    document.documentElement.dataset.intro = 'playing';
  } catch (e) {}
})();
`;

export default async function LangLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  if (!LANGS.includes(lang as Lang)) notFound();

  return (
    <html lang={lang === 'ko' ? 'ko-KR' : 'en'} suppressHydrationWarning>
      <head>
        <HeadAssets />
        <script dangerouslySetInnerHTML={{ __html: introScript }} />
      </head>
      <body>
        <a href="#content" className="skip">
          {t.skip[lang as Lang]}
        </a>
        {/* The footer waits on the page behind the sheet; the sheet slides up off it. */}
        <div className="sheet">
          <Header lang={lang as Lang} />
          {children}
        </div>
        <SiteFooter lang={lang as Lang} />
      </body>
    </html>
  );
}

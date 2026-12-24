import fs from 'node:fs/promises';
import path from 'node:path';
import { ImageResponse } from 'next/og';
import { formatDate } from './date';
import { getPosts, type PostMeta } from './posts';
import { site, t, type Lang } from './site';

export const OG_SIZE = { width: 1200, height: 630 };

/* The light tokens from globals.css. The renderer has neither CSS variables nor
   display-p3, so they are written out. */
const BG = '#fcfcfc';
const INK = '#0f0f0f';
const SECONDARY = '#575757';
const LINE = '#cfcfcf';
const ACCENT = '#ff5a00';

const PAD = 80;
const AXIS = OG_SIZE.width - PAD * 2;

const utc = (date: string) => Date.parse(`${date}T00:00:00Z`);

/** The renderer breaks Korean between any two glyphs whatever `word-break` says,
 *  so each word is its own box and the row wraps between boxes. */
function words(text: string, size: number) {
  return text.split(' ').map((word, i) => (
    <div key={i} style={{ display: 'flex', marginRight: size * 0.24 }}>
      {word}
    </div>
  ));
}

/**
 * The card a link turns into in a chat or a feed: the brand dot, the title, and
 * the index's year axis along the foot with this post's tick in the accent. So
 * no two cards are the same, and none of them needs drawing by hand.
 *
 * Rendered at build time. The face is in the repo because the renderer cannot
 * use a variable font or a CSS @font-face.
 */
export async function ogImage(lang: Lang, post?: PostMeta) {
  const font = await fs.readFile(
    path.join(process.cwd(), 'src', 'assets', 'fonts', 'Pretendard-Medium.otf'),
  );
  const posts = getPosts(lang);
  const times = posts.map((p) => utc(p.date));
  const lo = Math.min(...times);
  const span = Math.max(1, Math.max(...times) - lo);
  // This post's own tick last, so a neighbour on the same day cannot cover it.
  const ticks = [...posts].sort(
    (a, b) => Number(a.slug === post?.slug) - Number(b.slug === post?.slug),
  );

  const title = post?.title ?? site.title[lang];
  const titleSize = title.length > 44 ? 56 : 66;
  const foot = post
    ? `${formatDate(post.date, lang)}  ·  ${post.readingTime}${t.minutes[lang]}`
    : `${posts.length}${t.posts[lang]}`;

  return new ImageResponse(
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        padding: `72px ${PAD}px 64px`,
        background: BG,
        color: INK,
        fontFamily: 'Pretendard',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', fontSize: 30 }}>
        <div
          style={{ width: 20, height: 20, borderRadius: 10, background: ACCENT, marginRight: 18 }}
        />
        {lang === 'ko' ? site.authorKo : site.author}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {post?.topic && (
          <div style={{ display: 'flex', fontSize: 30, color: SECONDARY, marginBottom: 20 }}>
            {post.topic}
          </div>
        )}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            fontSize: titleSize,
            lineHeight: 1.28,
            letterSpacing: -1,
          }}
        >
          {words(title, titleSize)}
        </div>
        {!post && (
          <div
            style={{
              display: 'flex',
              marginTop: 24,
              fontSize: 32,
              lineHeight: 1.5,
              flexWrap: 'wrap',
              color: SECONDARY,
            }}
          >
            {words(site.description[lang], 32)}
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div
          style={{
            display: 'flex',
            position: 'relative',
            width: AXIS,
            height: 64,
            borderBottom: `2px solid ${LINE}`,
          }}
        >
          {ticks.map((p) => {
            const on = p.slug === post?.slug;
            return (
              <div
                key={p.slug}
                style={{
                  position: 'absolute',
                  bottom: 0,
                  left: ((utc(p.date) - lo) / span) * (AXIS - 6),
                  width: on ? 6 : 2,
                  height: on ? 64 : 34,
                  background: on ? ACCENT : INK,
                }}
              />
            );
          })}
        </div>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginTop: 20,
            fontSize: 26,
            color: SECONDARY,
          }}
        >
          <div style={{ display: 'flex' }}>{foot}</div>
          <div style={{ display: 'flex' }}>{new URL(site.url).host}</div>
        </div>
      </div>
    </div>,
    { ...OG_SIZE, fonts: [{ name: 'Pretendard', data: font, weight: 500, style: 'normal' }] },
  );
}

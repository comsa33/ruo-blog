import { notFound } from 'next/navigation';
import { OG_SIZE, ogImage } from '@/lib/og';
import { getAllParams, getPost } from '@/lib/posts';
import type { Lang } from '@/lib/site';

export const size = OG_SIZE;
export const contentType = 'image/png';
export const dynamic = 'force-static';

export function generateStaticParams() {
  return getAllParams();
}

export default async function Image({ params }: { params: Promise<{ lang: Lang; slug: string }> }) {
  const { lang, slug } = await params;
  const post = getPost(slug, lang);
  if (!post) notFound();
  return ogImage(lang, post);
}

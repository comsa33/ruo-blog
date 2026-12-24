import { OG_SIZE, ogImage } from '@/lib/og';
import { LANGS, type Lang } from '@/lib/site';

export const size = OG_SIZE;
export const contentType = 'image/png';
export const dynamic = 'force-static';

export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export default async function Image({ params }: { params: Promise<{ lang: Lang }> }) {
  return ogImage((await params).lang);
}

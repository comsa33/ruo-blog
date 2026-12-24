'use client';

import { usePathname } from 'next/navigation';
import type { Lang } from '@/lib/site';

/** The language of the page a client component is on — for its built-in labels. */
export function useLang(): Lang {
  return usePathname()?.startsWith('/en') ? 'en' : 'ko';
}

'use client';

import { useRef, useState } from 'react';
import { t } from '@/lib/site';
import { useLang } from '../useLang';
import styles from './ZoomImage.module.css';

/**
 * An image that opens at a size it can be read at. A board drawn 2,000px wide
 * is a texture in a 342px column; pressed, it fills the screen and scrolls.
 *
 * A native <dialog>, so Esc, focus and the inert page behind it come with it.
 * The large copy is only mounted once asked for.
 */
export function ZoomImage({
  src,
  alt,
  fit,
}: {
  src?: string;
  alt?: string;
  /** Opens at the screen's width. For phone screens, which are read that way. */
  fit?: boolean;
}) {
  const lang = useLang();
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        className={styles.trigger}
        aria-label={`${t.zoom[lang]}: ${alt ?? ''}`}
        onClick={() => {
          setOpen(true);
          dialog.current?.showModal();
        }}
      >
        {/* Plain <img>: screen readers announce it and right-click copy works. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} loading="lazy" />
      </button>
      <dialog
        ref={dialog}
        className={styles.dialog}
        aria-label={alt}
        onClose={() => setOpen(false)}
        // Pressing anywhere closes it. A drag to pan is not a press.
        onClick={() => dialog.current?.close()}
      >
        <button type="button" className={styles.close} aria-label={t.close[lang]}>
          ✕
        </button>
        {open && (
          <div className={styles.pan} tabIndex={0}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={alt} className={`${styles.large} ${fit ? styles.fit : ''}`} />
          </div>
        )}
      </dialog>
    </>
  );
}

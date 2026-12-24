import { ZoomImage } from './ZoomImage';
import styles from './Blocks.module.css';

export function Callout({
  children,
  label,
  accent,
}: {
  children: React.ReactNode;
  label?: string;
  accent?: boolean;
}) {
  return (
    <aside className={`${styles.callout} ${accent ? styles.accent : ''}`}>
      {label && <span className={styles.calloutLabel}>{label}</span>}
      {children}
    </aside>
  );
}

export function Metrics({ children }: { children: React.ReactNode }) {
  return <div className={styles.metrics}>{children}</div>;
}

export function Metric({ value, label }: { value: string; label: string }) {
  return (
    <div className={styles.metric}>
      <div className={styles.metricValue}>{value}</div>
      <div className={styles.metricLabel}>{label}</div>
    </div>
  );
}

export function Figure({
  src,
  alt,
  caption,
  screens,
}: {
  src?: string;
  alt?: string;
  caption?: string;
  /** Phone screenshots, each a third of the frame, in one centred row
      with the caption aligned to its left edge. */
  screens?: { src: string; alt: string }[];
}) {
  return (
    <figure
      className={`${styles.figure} ${screens ? styles.screensFigure : ''}`}
      style={screens ? ({ '--screens': screens.length } as React.CSSProperties) : undefined}
    >
      {screens ? (
        <div className={styles.screens}>
          {screens.map((s) => (
            <ZoomImage key={s.src} src={s.src} alt={s.alt} fit />
          ))}
        </div>
      ) : (
        <ZoomImage src={src} alt={alt} />
      )}
      {caption && <figcaption className={styles.figcaption}>{caption}</figcaption>}
    </figure>
  );
}

import styles from './Fit.module.css';

/**
 * Draws an SVG diagram twice — once for the frame, once for a phone — and lets
 * a media query pick. One 760-unit drawing scaled into 342px put its labels at
 * under 4px, so the phone needs its own layout rather than a smaller copy.
 *
 * CSS rather than a measured width, because the server cannot measure: the
 * right drawing is there on first paint and nothing shifts after hydration.
 * The other one is `display: none`, so it is out of the accessibility tree too.
 */
export function Fit({ children }: { children: (narrow: boolean) => React.ReactNode }) {
  return (
    <>
      <div className={styles.wide}>{children(false)}</div>
      <div className={styles.narrow}>{children(true)}</div>
    </>
  );
}

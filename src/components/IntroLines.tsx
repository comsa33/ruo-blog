'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './IntroLines.module.css';

/*
 * The index opens with its own year axis. Every week line and every post tick
 * of the axis is first drawn the height of the screen, so the page starts as
 * a field of hairlines in which the months with many posts already read as
 * dark bands. A swell passes down through the field once; then, left to right
 * — oldest to newest — each line draws back to its own length on the axis and
 * the baseline runs out under them. The last frame is the axis itself, line for
 * line, so the canvas is taken away without a seam and the page's usual
 * entrance carries on from there.
 *
 * Whether it plays is decided before first paint by the inline script in the
 * layout, which sets data-intro="playing" on <html>: index only, once per
 * session, not with reduced motion, not when arriving with a query or a hash.
 * While it plays the entrance (.rise) is held at its first frame and the real
 * axis is hidden but laid out, so its lines can be measured.
 *
 *   playing  → the field; nothing else of the page is shown
 *   landing  → the lines are settling; the rest of the page starts rising
 *   done     → the real axis is shown and the canvas is gone
 *
 * Any scroll, key or press ends it at once.
 */

/** When the lines start drawing back to the axis. */
const T_BACK = 1.0;
/** How long one line takes to settle, and how far apart oldest and newest start. */
const SETTLE = 0.6;
const SPREAD = 0.4;
/** The rest of the page starts rising once most of the lines are down. */
const T_LAND = T_BACK + 0.55;
const T_END = T_BACK + SPREAD + SETTLE;

const c01 = (x: number) => Math.max(0, Math.min(1, x));
const seg = (t: number, a: number, b: number) => c01((t - a) / (b - a));
const lerp = (a: number, b: number, p: number) => a + (b - a) * p;

/** cubic-bezier(x1, y1, x2, y2) as a function of x — the --ease-out token. */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const fx = (s: number) => 3 * x1 * s * (1 - s) ** 2 + 3 * x2 * s * s * (1 - s) + s ** 3;
  const fy = (s: number) => 3 * y1 * s * (1 - s) ** 2 + 3 * y2 * s * s * (1 - s) + s ** 3;
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 20; i++) {
      const mid = (lo + hi) / 2;
      if (fx(mid) < x) lo = mid;
      else hi = mid;
    }
    return fy((lo + hi) / 2);
  };
}
/** var(--ease-out) and var(--ease) from globals.css. */
const easeOut = bezier(0.16, 1, 0.3, 1);
const ease = bezier(0.32, 0.72, 0, 1);

type Line = { x: number; top: number; bottom: number; f: number; color: string };

export function IntroLines() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [gone, setGone] = useState(false);
  // Rendered into <body>: an ancestor in the page holds a transform or filter,
  // which would make position: fixed relative to it rather than the viewport.
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.body), []);

  useEffect(() => {
    if (!host) return;
    const root = document.documentElement;
    const canvas = ref.current;
    const axis = document.querySelector<HTMLElement>('[data-intro-axis] [data-axis]');
    const ctx = canvas?.getContext('2d');
    if (root.dataset.intro !== 'playing' || !canvas || !axis || !ctx) {
      if (root.dataset.intro === 'playing') root.dataset.intro = 'done';
      setGone(true);
      return;
    }

    const cs = getComputedStyle(root);
    const W = window.innerWidth;
    const H = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    // In pixels, not 100vh: on phones (and some windows) 100vh is not the
    // visible height, and a stretched canvas lands the lines off the axis.
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.scale(dpr, dpr);

    const top0 = parseFloat(cs.getPropertyValue('--header-h')) || 56;
    const weekColor = cs.getPropertyValue('--line-strong').trim();
    const tickColor = cs.getPropertyValue('--ink').trim();
    const baseColor = cs.getPropertyValue('--line').trim();
    const weekEls = Array.from(axis.querySelectorAll('[data-week]'));
    const tickEls = Array.from(axis.querySelectorAll('[data-tick]'));
    /* Measured every frame, not once: the web fonts arrive while this runs and
       move the hero, and with it the axis. The landing has to be where the axis
       is when the canvas is taken away, not where it was at the first frame.
       It is under a hundred rects. */
    let box = axis.getBoundingClientRect();
    const lineOf = (el: Element, color: string): Line => {
      const r = el.getBoundingClientRect();
      return {
        x: r.left + 0.5,
        top: r.top,
        bottom: r.bottom,
        f: c01((r.left - box.left) / box.width),
        color,
      };
    };
    const measure = () => {
      box = axis.getBoundingClientRect();
      // Weeks first, so the post ticks are drawn over them.
      return [
        ...weekEls.map((el) => lineOf(el, weekColor)),
        ...tickEls.map((el) => lineOf(el, tickColor)),
      ];
    };

    let raf = 0;
    let t0 = 0;
    let stage: 'playing' | 'landing' = 'playing';
    let over = false;

    const finish = () => {
      if (over) return;
      over = true;
      cancelAnimationFrame(raf);
      root.dataset.intro = 'done';
      try {
        sessionStorage.setItem('intro', '1');
      } catch {
        // Storage unavailable: it plays again next visit.
      }
      setGone(true);
    };

    const draw = (t: number) => {
      const lines = measure();
      const baseY = box.bottom - 0.5;
      ctx.clearRect(0, 0, W, H);
      // The swell: in, once down the field, and out before the lines go back.
      const amp = easeOut(seg(t, 0.15, 0.6)) * (1 - ease(seg(t, T_BACK - 0.25, T_BACK + 0.35)));
      const cy = lerp(top0 - H * 0.2, H * 1.1, ease(seg(t, 0.1, T_BACK + 0.2)));
      const sig = H * 0.22;
      ctx.lineWidth = 1;
      for (const l of lines) {
        const grow = easeOut(seg(t, l.f * 0.25, 0.45 + l.f * 0.25));
        if (grow <= 0) continue;
        const back = easeOut(seg(t, T_BACK + l.f * SPREAD, T_BACK + l.f * SPREAD + SETTLE));
        const y0 = lerp(top0, l.top, back);
        const y1 = lerp(lerp(top0, H, grow), l.bottom, back);
        ctx.strokeStyle = l.color;
        ctx.beginPath();
        if (amp * (1 - back) < 0.05) {
          ctx.moveTo(l.x, y0);
          ctx.lineTo(l.x, y1);
        } else {
          for (let y = y0; y <= y1; y += 6) {
            const g = Math.exp(-((y - cy) ** 2) / (2 * sig * sig));
            const dx =
              amp *
              (1 - back) *
              g *
              (9 * Math.sin(y * 0.021 - t * 2.4 + l.x * 0.035) +
                5 * Math.sin(l.x * 0.012 + y * 0.004));
            if (y === y0) ctx.moveTo(l.x + dx, y);
            else ctx.lineTo(l.x + dx, y);
          }
        }
        ctx.stroke();
      }
      // The axis's own bottom rule runs out under the settling lines.
      const run = easeOut(seg(t, T_BACK, T_END));
      if (run > 0) {
        ctx.strokeStyle = baseColor;
        ctx.beginPath();
        ctx.moveTo(box.left, baseY);
        ctx.lineTo(lerp(box.left, box.right, run), baseY);
        ctx.stroke();
      }
    };

    const tick = (now: number) => {
      if (!t0) t0 = now;
      const t = (now - t0) / 1000;
      draw(t);
      if (stage === 'playing' && t >= T_LAND) {
        stage = 'landing';
        root.dataset.intro = 'landing';
      }
      if (t >= T_END) finish();
      else raf = requestAnimationFrame(tick);
    };

    const opts = { passive: true } as const;
    window.addEventListener('wheel', finish, opts);
    window.addEventListener('touchstart', finish, opts);
    window.addEventListener('pointerdown', finish, opts);
    window.addEventListener('keydown', finish);
    // Restored somewhere down the page: there is no first screen to open.
    if (window.scrollY > 8) finish();
    else raf = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('wheel', finish);
      window.removeEventListener('touchstart', finish);
      window.removeEventListener('pointerdown', finish);
      window.removeEventListener('keydown', finish);
      // Leaving the index: the next page should enter as it always does.
      if (root.dataset.intro === 'done') delete root.dataset.intro;
    };
  }, [host]);

  if (gone || !host) return null;
  return createPortal(<canvas ref={ref} className={styles.canvas} aria-hidden />, host);
}

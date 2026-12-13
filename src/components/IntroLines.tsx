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
const T_BACK = 1.25;
/** How long one line takes to settle, and how far apart oldest and newest start. */
const SETTLE = 0.85;
const SPREAD = 0.75;
/** The rest of the page starts rising once most of the lines are down. */
const T_LAND = T_BACK + SPREAD * 0.75;
const T_END = T_BACK + SPREAD + SETTLE;
/** The newest post's line is drawn in the accent and cools to ink as it lands. */
const COOL = 0.45;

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

type Line = { x: number; top: number; bottom: number; f: number; color: string; lead?: boolean };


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
    // display-p3, so the accent here is the same orange as the page's.
    const ctx = canvas?.getContext('2d', { colorSpace: 'display-p3' });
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
    const accent = cs.getPropertyValue('--accent').trim();
    // The brand dot in the header: the accent threads are pulled into it.
    const home = document.querySelector<HTMLElement>('[data-dot-home]');
    let pulsed = false;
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
      const ticks = tickEls.map((el) => lineOf(el, tickColor));
      // The newest post — the rightmost tick — is the one line in the accent.
      let lead = ticks[0];
      for (const l of ticks) if (l.x > lead.x) lead = l;
      if (lead) lead.lead = true;
      // Drawn last, over everything else.
      return [...weekEls.map((el) => lineOf(el, weekColor)), ...ticks.filter((l) => l !== lead), lead];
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
      const hb = home?.getBoundingClientRect();
      const hx = hb ? hb.left + hb.width / 2 : 0;
      const hy = hb ? hb.top + hb.height / 2 : 0;
      /* A thread from (ax, ay) into the brand dot: its head shoots up to the dot
         along a slack curve, then the tail is reeled in after it. u runs 0 → 1. */
      const thread = (ax: number, ay: number, u: number, width: number, alpha: number) => {
        if (!hb || u <= 0 || u >= 1) return;
        const head = easeOut(seg(u, 0, 0.45));
        const tail = ease(seg(u, 0.3, 1));
        if (head - tail < 0.002) return;
        const d = Math.hypot(hx - ax, hy - ay);
        // Slack at first, pulled taut as it is reeled in.
        const sag = d * 0.22 * (1 - tail);
        const cx = (ax + hx) / 2 + sag * 0.35;
        const cyy = (ay + hy) / 2 + sag;
        const at = (p: number): [number, number] => [
          (1 - p) ** 2 * ax + 2 * (1 - p) * p * cx + p * p * hx,
          (1 - p) ** 2 * ay + 2 * (1 - p) * p * cyy + p * p * hy,
        ];
        ctx.beginPath();
        for (let k = 0; k <= 24; k++) {
          const [px, py] = at(lerp(tail, head, k / 24));
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.lineWidth = width;
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = accent;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 1;
      };
      // The swell: in, once down the field, and out as the lines go back.
      const amp = easeOut(seg(t, 0.1, 0.55)) * (1 - ease(seg(t, T_BACK - 0.3, T_BACK + 0.5)));
      const cy = lerp(top0 - H * 0.25, H * 1.15, ease(seg(t, 0.05, T_BACK + 0.35)));
      const sig = H * 0.26;
      for (const l of lines) {
        if (!l) continue;
        const grow = easeOut(seg(t, l.f * 0.3, 0.5 + l.f * 0.3));
        if (grow <= 0) continue;
        const start = T_BACK + l.f * SPREAD;
        const s = seg(t, start, start + SETTLE);
        // Both ends close in on the tick; near the end its length springs past
        // and back. Both end exactly on the measured tick.
        const len = l.bottom - l.top;
        const y1 = lerp(lerp(top0, H, grow), l.bottom, easeOut(seg(s, 0, 0.7)));
        const stretch = s > 0 ? len * 1.1 * (1 - s) ** 2 * Math.sin(2 * Math.PI * 2.5 * s) : 0;
        const y0 = Math.min(lerp(top0, l.top, easeOut(s)) - stretch, y1 - 1);
        // As it lands the line rings like a plucked string, dying out by the end.
        const ring = 7 * (1 - s) ** 2 * Math.sin((t - start) * 2 * Math.PI * 6) * (s > 0 ? 1 : 0);
        const wave = amp * (1 - easeOut(s));
        const path = () => {
          ctx.beginPath();
          if (wave < 0.02 && Math.abs(ring) < 0.05) {
            ctx.moveTo(l.x, y0);
            ctx.lineTo(l.x, y1);
            return;
          }
          const len = Math.max(1, y1 - y0);
          for (let y = y0; ; y = Math.min(y1, y + 5)) {
            const g = Math.exp(-((y - cy) ** 2) / (2 * sig * sig));
            const dx =
              wave *
                g *
                (34 * Math.sin(y * 0.017 - t * 3.1 + l.x * 0.03) +
                  14 * Math.sin(l.x * 0.011 + y * 0.005 - t * 1.3)) +
              ring * Math.sin((Math.PI * (y - y0)) / len);
            if (y === y0) ctx.moveTo(l.x + dx, y);
            else ctx.lineTo(l.x + dx, y);
            if (y >= y1) break;
          }
        };
        path();
        if (l.lead) {
          // Accent, slightly heavier, cooling to the tick's ink over the last of its landing.
          const warm = 1 - seg(s, 1 - COOL, 1);
          ctx.lineWidth = 1;
          ctx.globalAlpha = 1;
          ctx.strokeStyle = l.color;
          ctx.stroke();
          ctx.lineWidth = 1 + 0.8 * warm;
          ctx.globalAlpha = warm;
          ctx.strokeStyle = accent;
          ctx.stroke();
          ctx.globalAlpha = 1;
          ctx.lineWidth = 1;
          // Its accent leaves it last, as the heaviest thread.
          thread(l.x, y0, seg(s, 0.35, 1), 1.3, 1);
        } else {
          ctx.lineWidth = 1;
          ctx.strokeStyle = l.color;
          ctx.stroke();
          // A flash of the accent runs along the axis with the landing front.
          const flash = Math.sin(Math.PI * seg(s, 0.05, 0.6));
          if (flash > 0.01) {
            ctx.globalAlpha = 0.75 * flash;
            ctx.strokeStyle = accent;
            ctx.stroke();
            ctx.globalAlpha = 1;
          }
          thread(l.x, y0, seg(s, 0.1, 0.8), 0.6, l.color === weekColor ? 0.45 : 0.85);
        }
      }
      // The dot takes the last thread in with a beat.
      if (!pulsed && home && t >= T_END - 0.08) {
        pulsed = true;
        home.animate(
          [{ transform: 'scale(1)' }, { transform: 'scale(2)' }, { transform: 'scale(1)' }],
          { duration: 520, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
        );
      }
      // The axis's own bottom rule runs out under the settling lines, with the front.
      const run = easeOut(seg(t, T_BACK, T_BACK + SPREAD + SETTLE * 0.5));
      if (run > 0) {
        ctx.lineWidth = 1;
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

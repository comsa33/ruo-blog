'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './IntroLines.module.css';

/*
 * The index opens as a field of hairlines: every week line and every post tick
 * of the year axis drawn the height of the screen, so the months with many
 * posts already read as dark bands. A swell passes down through it. Then each
 * line turns into a thread with a weight of its own and is caught at some
 * point along its length and hauled into the brand dot in the header. The
 * rest of it follows as a rope would: it swings, folds and hangs under its own
 * weight while it is reeled in. Nothing about it is uniform — where it is
 * caught, how heavy it is, when and how fast it goes. Each line covers its own
 * strip of the page, and the strip opens as its thread goes. The dot takes
 * every thread in with a small beat. When the last one is in, the page is all
 * there and the canvas is taken away.
 *
 * Whether it plays is decided before first paint by the inline script in the
 * layout, which sets data-intro="playing" on <html>: index only, once per
 * session, not with reduced motion, not when arriving with a query or a hash.
 *
 *   playing  → the page is held hidden until the canvas covers it
 *   veiled   → the page is in its final state, under the canvas
 *   done     → the canvas is gone
 *
 * Any scroll, key or press ends it at once.
 */

/** When the first threads start being pulled. */
const T_PULL = 1.05;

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

/** The same irregular schedule on every visit: a small seeded generator. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Line = { x: number; f: number; color: string; weak: boolean };
type Pull = {
  start: number;
  /** Where along the line it is caught, 0 top … 1 foot. */
  at: number;
  /** How long the caught point takes to reach the dot. */
  haul: number;
  /** How long the rest takes to be reeled in, from a little after the catch. */
  reel: number;
  gravity: number;
  damping: number;
  width: number;
  bow: number;
};

/** Rope segment length in px, and the simulation step. */
const SEG = 14;
const DT = 1 / 120;

type Rope = { x: Float32Array; y: Float32Array; px: Float32Array; py: Float32Array; live: boolean; gone: boolean; gx: number; gy: number };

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
    // visible height, and a stretched canvas would not cover the screen.
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.scale(dpr, dpr);

    const top0 = parseFloat(cs.getPropertyValue('--header-h')) || 56;
    const bg = cs.getPropertyValue('--bg').trim();
    const weekColor = cs.getPropertyValue('--line-strong').trim();
    const tickColor = cs.getPropertyValue('--ink').trim();
    const accent = cs.getPropertyValue('--accent').trim();
    // The brand dot in the header: every thread is pulled into it.
    const home = document.querySelector<HTMLElement>('[data-dot-home]');

    const box = axis.getBoundingClientRect();
    const lineOf = (el: Element, color: string, weak: boolean): Line => {
      const r = el.getBoundingClientRect();
      return { x: r.left + 0.5, f: c01((r.left - box.left) / box.width), color, weak };
    };
    const lines = [
      ...Array.from(axis.querySelectorAll('[data-week]')).map((el) => lineOf(el, weekColor, true)),
      ...Array.from(axis.querySelectorAll('[data-tick]')).map((el) => lineOf(el, tickColor, false)),
    ];

    /* Each line covers the strip of screen nearest to it; the outermost
       strips run to the edges, so together they cover the page. */
    // The page's own column (the one painted in --bg); outside it is bare.
    let frame: HTMLElement | null = axis;
    while (frame && frame !== document.body) {
      const c = getComputedStyle(frame).backgroundColor;
      if (c && c !== 'transparent' && !c.endsWith(', 0)')) break;
      frame = frame.parentElement;
    }
    const fr = frame && frame !== document.body ? frame.getBoundingClientRect() : null;
    const fL = fr ? fr.left : 0;
    const fR = fr ? fr.right : W;
    const xs = lines.map((l) => l.x).sort((a, b) => a - b);
    const strip = (x: number) => {
      const i = xs.indexOf(x);
      const left = i <= 0 ? fL : (xs[i - 1] + x) / 2;
      const right = i >= xs.length - 1 ? fR : (x + xs[i + 1]) / 2;
      return [left, right] as const;
    };
    const strips = lines.map((l) => strip(l.x));

    /* Irregular rhythm: the threads go in bursts, each burst a little ragged,
       each thread with its own speed and weight. The newest post goes last
       and heaviest. */
    const rand = rng(lines.length * 7919 + 17);
    let newest = -1;
    lines.forEach((l, i) => {
      if (!l.weak && (newest < 0 || l.x > lines[newest].x)) newest = i;
    });
    const pulls: Pull[] = lines.map(() => {
      const burst = Math.floor(rand() * 6);
      const heavy = rand() ** 2.5;
      return {
        start: T_PULL + burst * 0.22 + rand() * 0.25 + (rand() < 0.15 ? 0.35 : 0),
        at: 0.08 + rand() * 0.84,
        haul: 0.35 + rand() * 0.45,
        reel: 0.6 + rand() * 0.7,
        gravity: 500 + heavy * 2600,
        damping: 0.955 + rand() * 0.03,
        width: 0.5 + heavy * 2.4,
        bow: (rand() - 0.5) * 2,
      };
    });
    const endOf = (p: Pull) => p.start + 0.15 + p.reel;
    const last = Math.max(...pulls.map(endOf));
    if (newest >= 0)
      pulls[newest] = { start: last - 0.95, at: 0.5, haul: 0.55, reel: 0.85, gravity: 2800, damping: 0.97, width: 3, bow: 0.7 };
    const T_END = Math.max(...pulls.map(endOf)) + 0.15;

    const vLen = H - top0;
    const n = Math.max(3, Math.ceil(vLen / SEG) + 1);
    const ropes: Rope[] = lines.map(() => ({
      x: new Float32Array(n),
      y: new Float32Array(n),
      px: new Float32Array(n),
      py: new Float32Array(n),
      live: false,
      gone: false,
      gx: 0,
      gy: 0,
    }));

    let raf = 0;
    let t0 = 0;
    let over = false;
    let simT = 0;
    const beats: { at: number; k: number }[] = [];

    const finish = () => {
      if (over) return;
      over = true;
      cancelAnimationFrame(raf);
      if (home) home.style.transform = '';
      root.dataset.intro = 'done';
      try {
        sessionStorage.setItem('intro', '1');
      } catch {
        // Storage unavailable: it plays again next visit.
      }
      setGone(true);
    };

    // The swell: in, once down the field, and out as the threads go.
    const amp = (t: number) =>
      easeOut(seg(t, 0.1, 0.55)) * (1 - ease(seg(t, T_PULL - 0.2, T_PULL + 0.9)));
    const sig = H * 0.26;
    const fieldX = (l: Line, y: number, t: number) => {
      const cy = lerp(top0 - H * 0.25, H * 1.15, ease(seg(t, 0.05, T_PULL + 0.3)));
      const g = Math.exp(-((y - cy) ** 2) / (2 * sig * sig));
      return (
        l.x +
        amp(t) *
          g *
          (34 * Math.sin(y * 0.017 - t * 3.1 + l.x * 0.03) +
            14 * Math.sin(l.x * 0.011 + y * 0.005 - t * 1.3))
      );
    };
    const dot = () => {
      const hb = home?.getBoundingClientRect();
      return hb ? [hb.left + hb.width / 2, hb.top + hb.height / 2] : [W / 2, top0 / 2];
    };

    /** One step of every rope that has been caught: Verlet, then lengths. */
    const step = (t: number) => {
      const [hx, hy] = dot();
      lines.forEach((l, i) => {
        const p = pulls[i];
        const r = ropes[i];
        if (r.gone || t < p.start) return;
        if (!r.live) {
          for (let k = 0; k < n; k++) {
            const y = top0 + (vLen * k) / (n - 1);
            r.x[k] = r.px[k] = fieldX(l, y, t);
            r.y[k] = r.py[k] = y;
          }
          r.live = true;
          const gk = Math.round(p.at * (n - 1));
          r.gx = r.x[gk];
          r.gy = r.y[gk];
        }
        const gk = Math.round(p.at * (n - 1));
        // The caught point is hauled along a bowed path, slow to give, then fast.
        const u = seg(t, p.start, p.start + p.haul) ** 1.8;
        const mx = (r.gx + hx) / 2;
        const my = (r.gy + hy) / 2;
        const dx = hx - r.gx;
        const dy = hy - r.gy;
        const cx = mx - dy * 0.35 * p.bow;
        const cy = my + dx * 0.35 * p.bow;
        const gx = (1 - u) ** 2 * r.gx + 2 * (1 - u) * u * cx + u * u * hx;
        const gy = (1 - u) ** 2 * r.gy + 2 * (1 - u) * u * cy + u * u * hy;
        // Reeled in: the rope is fed into the dot from the caught point outwards,
        // faster and faster; what is not yet in hangs and swings from there.
        const side = Math.max(gk, n - 1 - gk);
        const fed = side * seg(t, p.start + 0.15, p.start + 0.15 + p.reel) ** 2;
        if (fed >= side) {
          r.gone = true;
          beats.push({ at: t, k: 0.04 + p.width * 0.08 });
          return;
        }
        const lo = gk - fed;
        const hi = gk + fed;
        const pinned = (k: number) => k >= lo && k <= hi;
        const rest = vLen / (n - 1);
        // Near the end the dot draws the last of it in.
        const suck = 120 * seg(t, p.start + 0.15 + p.reel * 0.6, p.start + 0.15 + p.reel);
        for (let k = 0; k < n; k++) {
          if (pinned(k)) continue;
          const vx = (r.x[k] - r.px[k]) * p.damping;
          const vy = (r.y[k] - r.py[k]) * p.damping;
          r.px[k] = r.x[k];
          r.py[k] = r.y[k];
          r.x[k] += vx + (hx - r.x[k]) * suck * DT * DT;
          r.y[k] += vy + (p.gravity + (hy - r.y[k]) * suck) * DT * DT;
        }
        for (let it = 0; it < 8; it++) {
          for (let k = 0; k < n; k++) {
            if (pinned(k)) {
              r.x[k] = gx;
              r.y[k] = gy;
            }
          }
          for (let k = 0; k < n - 1; k++) {
            const pa = pinned(k);
            const pb = pinned(k + 1);
            if (pa && pb) continue;
            const ex = r.x[k + 1] - r.x[k];
            const ey = r.y[k + 1] - r.y[k];
            const d = Math.hypot(ex, ey) || 1e-6;
            const diff = (d - rest) / d;
            const wa = pa ? 0 : pb ? 1 : 0.5;
            const wb = pb ? 0 : pa ? 1 : 0.5;
            r.x[k] += ex * diff * wa;
            r.y[k] += ey * diff * wa;
            r.x[k + 1] -= ex * diff * wb;
            r.y[k + 1] -= ey * diff * wb;
          }
        }
        for (let k = 0; k < n; k++) {
          if (pinned(k)) {
            r.x[k] = gx;
            r.y[k] = gy;
          }
        }
      });
    };
    const simulate = (t: number) => {
      // At most a fifth of a second per frame: a stalled tab skips ahead
      // rather than running a long catch-up.
      if (t - simT > 0.2) simT = t - 0.2;
      while (simT + DT <= t) {
        simT += DT;
        step(simT);
      }
    };

    const draw = (t: number) => {
      simulate(t);
      ctx.clearRect(0, 0, W, H);

      // The page, behind: each strip opens as its thread goes, and what is
      // left of the cover thins out towards the end.
      ctx.fillStyle = bg;
      const fade = 1 - ease(seg(t, T_PULL + 0.9, T_END - 0.2));
      lines.forEach((l, i) => {
        const p = pulls[i];
        const a = fade * (1 - ease(seg(t, p.start + 0.05, p.start + 0.6)));
        if (a <= 0.01) return;
        const [x0, x1] = strips[i];
        ctx.globalAlpha = a;
        ctx.fillRect(x0, top0, x1 - x0 + 0.5, vLen);
      });
      ctx.globalAlpha = 1;

      lines.forEach((l, i) => {
        const p = pulls[i];
        const r = ropes[i];
        if (r.gone) return;
        ctx.beginPath();
        let pulled = 0;
        if (!r.live) {
          const grow = easeOut(seg(t, l.f * 0.3, 0.5 + l.f * 0.3));
          if (grow <= 0) return;
          const foot = lerp(top0, H, grow);
          for (let y = top0; ; y = Math.min(foot, y + 6)) {
            if (y === top0) ctx.moveTo(fieldX(l, y, t), y);
            else ctx.lineTo(fieldX(l, y, t), y);
            if (y >= foot) break;
          }
        } else {
          pulled = ease(seg(t, p.start, p.start + 0.45));
          // Through the midpoints, so the rope reads as one smooth curve.
          ctx.moveTo(r.x[0], r.y[0]);
          for (let k = 1; k < n - 1; k++) {
            ctx.quadraticCurveTo(r.x[k], r.y[k], (r.x[k] + r.x[k + 1]) / 2, (r.y[k] + r.y[k + 1]) / 2);
          }
          ctx.lineTo(r.x[n - 1], r.y[n - 1]);
        }
        ctx.lineWidth = lerp(1, p.width, pulled);
        if (pulled < 1) {
          ctx.globalAlpha = 1 - pulled;
          ctx.strokeStyle = l.color;
          ctx.stroke();
        }
        if (pulled > 0) {
          ctx.globalAlpha = pulled * (l.weak ? 0.7 : 1);
          ctx.strokeStyle = accent;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      });

      // The dot gulps each thread as its end goes in, the heavier the harder.
      if (home) {
        let s = 0;
        for (const b of beats) s += b.k * Math.exp(-(t - b.at) * 9);
        home.style.transform = `scale(${(1 + Math.min(0.7, s)).toFixed(3)})`;
      }
    };
    const tick = (now: number) => {
      if (!t0) t0 = now;
      const t = (now - t0) / 1000;
      draw(t);
      // The canvas now covers the page: let it be there, finished, behind.
      if (root.dataset.intro === 'playing') root.dataset.intro = 'veiled';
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
      if (home) home.style.transform = '';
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

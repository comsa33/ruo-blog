'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './IntroLines.module.css';

/*
 * The index opens as a field of hairlines: every week line and every post tick
 * of the year axis drawn the height of the screen, so the months with many
 * posts already read as dark bands. A swell passes down through it. Then the
 * lines are reeled one by one into the brand dot in the header — each a thread
 * of its own weight, at its own moment, accelerating as it goes — and the page
 * is behind them: each line covers its own strip of the screen, and the strip
 * opens from the bottom up as its thread is pulled out. The dot takes every
 * thread in with a small beat. When the last thread is in, the page is all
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
type Pull = { start: number; dur: number; width: number; bow: number };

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
      const heavy = rand() ** 3;
      return {
        start: T_PULL + burst * 0.24 + rand() * 0.2 + (rand() < 0.15 ? 0.3 : 0),
        dur: 0.55 + rand() * 0.75,
        width: 0.5 + heavy * 2.4,
        bow: (rand() - 0.5) * 2,
      };
    });
    const last = Math.max(...pulls.map((p) => p.start + p.dur));
    if (newest >= 0) pulls[newest] = { start: last - 0.35, dur: 0.85, width: 3, bow: 0.6 };
    const T_END = Math.max(...pulls.map((p) => p.start + p.dur)) + 0.12;

    let raf = 0;
    let t0 = 0;
    let over = false;
    const beats: { at: number; k: number }[] = [];
    const arrived = new Set<number>();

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

    const draw = (t: number) => {
      ctx.clearRect(0, 0, W, H);
      const hb = home?.getBoundingClientRect();
      const hx = hb ? hb.left + hb.width / 2 : 0;
      const hy = hb ? hb.top + hb.height / 2 : top0 / 2;

      // The swell: in, once down the field, and out as the threads go.
      const amp = easeOut(seg(t, 0.1, 0.55)) * (1 - ease(seg(t, T_PULL - 0.2, T_PULL + 0.9)));
      const cy = lerp(top0 - H * 0.25, H * 1.15, ease(seg(t, 0.05, T_PULL + 0.3)));
      const sig = H * 0.26;
      const vLen = H - top0;

      const state = lines.map((l, i) => {
        const p = pulls[i];
        const grow = easeOut(seg(t, l.f * 0.3, 0.5 + l.f * 0.3));
        // Sucked in: slow to give, then faster and faster.
        const q = seg(t, p.start, p.start + p.dur) ** 1.8;
        // Just before it gives, the thread's head shoots up to the dot.
        const shot = easeOut(seg(t, p.start - 0.28, p.start + 0.05));
        return { grow, q, shot };
      });

      // The page, behind: each strip still covered above its thread's tail,
      // and what is left of the cover thins out towards the end.
      ctx.fillStyle = bg;
      ctx.globalAlpha = 1 - ease(seg(t, T_PULL + 0.7, T_END - 0.15));
      lines.forEach((l, i) => {
        const { q } = state[i];
        const tailY = H - q * (vLen * 1.6);
        if (tailY <= top0) return;
        const [a, b] = strips[i];
        ctx.fillRect(a, top0, b - a + 0.5, tailY - top0);
      });
      ctx.globalAlpha = 1;

      lines.forEach((l, i) => {
        const { grow, q, shot } = state[i];
        if (grow <= 0 || q >= 1) return;
        const p = pulls[i];
        const xAt = (y: number) => {
          const g = Math.exp(-((y - cy) ** 2) / (2 * sig * sig));
          return (
            l.x +
            amp *
              g *
              (34 * Math.sin(y * 0.017 - t * 3.1 + l.x * 0.03) +
                14 * Math.sin(l.x * 0.011 + y * 0.005 - t * 1.3))
          );
        };
        const ax = xAt(top0);
        const d = Math.hypot(hx - ax, hy - top0);
        // Slack while it shoots, drawn taut as it is reeled in.
        const sag = d * (0.18 + 0.12 * Math.abs(p.bow)) * (1 - q);
        const cx = (ax + hx) / 2 + sag * p.bow;
        const cyy = (top0 + hy) / 2 + sag;
        const at = (u: number): [number, number] => [
          (1 - u) ** 2 * ax + 2 * (1 - u) * u * cx + u * u * hx,
          (1 - u) ** 2 * top0 + 2 * (1 - u) * u * cyy + u * u * hy,
        ];
        // One path: up the line from its foot, then along the curve to the dot.
        // The tail runs along it; the head is at the line's top, then the dot.
        const cLen = d * 1.15;
        const total = vLen + cLen;
        const tail = q * total;
        const foot = lerp(top0, H, grow);
        ctx.beginPath();
        let started = false;
        const put = (x: number, y: number) => {
          if (!started) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
          started = true;
        };
        if (tail < vLen) {
          for (let y = Math.min(foot, H - tail); ; y = Math.max(top0, y - 6)) {
            put(xAt(y), y);
            if (y <= top0) break;
          }
        }
        if (shot > 0) {
          const u0 = Math.max(0, (tail - vLen) / cLen);
          for (let k = 0; k <= 28; k++) {
            const u = lerp(u0, shot, k / 28);
            if (u > shot) break;
            const [px, py] = at(u);
            put(px, py);
          }
        }
        if (!started) return;
        const pulled = c01(shot * 0.6 + q * 1.4);
        ctx.lineWidth = lerp(1, p.width, pulled);
        if (pulled < 1) {
          ctx.globalAlpha = 1 - pulled;
          ctx.strokeStyle = l.color;
          ctx.stroke();
        }
        ctx.globalAlpha = pulled * (l.weak ? 0.7 : 1);
        ctx.strokeStyle = accent;
        ctx.stroke();
        ctx.globalAlpha = 1;
      });

      // The dot gulps each thread as it arrives, the heavier the harder.
      lines.forEach((_, i) => {
        if (state[i].q >= 1 && !arrived.has(i)) {
          arrived.add(i);
          beats.push({ at: t, k: 0.04 + pulls[i].width * 0.08 });
        }
      });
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

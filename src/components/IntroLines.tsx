'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import styles from './IntroLines.module.css';

/*
 * The index opens as a field of hairlines: every week line and every post tick
 * of the year axis drawn the height of the screen, so the months with many
 * posts already read as dark bands. A swell passes down through it. Then the
 * lines are flicked off, each its own way, away from the brand dot in the
 * header — and the dot will not let them go: it gets hold of each one's end
 * and drags it in, and the rest follows as a rope would. Some are spun in,
 * some flap like cloth, some just slither after their end; each has its own
 * weight and its own moment. Each line covers its own strip of the page, and
 * the strip opens as its thread goes. The dot takes every thread in with a
 * small beat and a ripple, the threads leave silk trails, and the last one in
 * sets off a shockwave. When it has run out, the page is all there and the
 * canvas is taken away.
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
type Style = 'whirl' | 'flutter' | 'slither';
type Pull = {
  start: number;
  /** How long it flies off before the dot gets hold of its end. */
  flee: number;
  /** Which way and how hard it flies off, px/s. */
  vx: number;
  vy: number;
  /** How long its end takes to reach the dot, then how long the rest takes. */
  haul: number;
  reel: number;
  gravity: number;
  damping: number;
  width: number;
  style: Style;
  /** Spin direction for a whirl, phase for a flutter. */
  spin: number;
};

/** Rope segment length in px, and the simulation step. */
const SEG = 14;
const DT = 1 / 120;

type Rope = { x: Float32Array; y: Float32Array; px: Float32Array; py: Float32Array; live: boolean; caught: boolean; gone: boolean; gx: number; gy: number };

export function IntroLines() {
  const ref = useRef<HTMLCanvasElement>(null);
  const veilRef = useRef<HTMLCanvasElement>(null);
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
    // The cover over the page lives on its own canvas, under the threads, so
    // the threads can leave trails without smearing it.
    const veil = veilRef.current;
    const vctx = veil?.getContext('2d');
    if (root.dataset.intro !== 'playing' || !canvas || !axis || !ctx || !veil || !vctx) {
      if (root.dataset.intro === 'playing') root.dataset.intro = 'done';
      setGone(true);
      return;
    }

    const cs = getComputedStyle(root);
    const W = window.innerWidth;
    const H = window.innerHeight;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    // In pixels, not 100vh: on phones (and some windows) 100vh is not the
    // visible height, and a stretched canvas would not cover the screen.
    for (const c of [canvas, veil]) {
      c.width = Math.round(W * dpr);
      c.height = Math.round(H * dpr);
      c.style.width = `${W}px`;
      c.style.height = `${H}px`;
    }
    ctx.scale(dpr, dpr);
    vctx.scale(dpr, dpr);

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
    const vLen = H - top0;
    const rand = rng(lines.length * 7919 + 17);
    let newest = -1;
    lines.forEach((l, i) => {
      if (!l.weak && (newest < 0 || l.x > lines[newest].x)) newest = i;
    });
    const [hx0, hy0] = (() => {
      const hb = home?.getBoundingClientRect();
      return hb ? [hb.left + hb.width / 2, hb.top + hb.height / 2] : [W / 2, top0 / 2];
    })();
    const styles3: Style[] = ['whirl', 'flutter', 'slither'];
    const pulls: Pull[] = lines.map((l) => {
      const heavy = rand() ** 2.5;
      // Off and away from the dot, each its own way.
      const mid = top0 + vLen * 0.5;
      const ang = Math.atan2(mid - hy0, l.x - hx0) + (rand() - 0.5) * 0.8;
      const speed = 380 + rand() * 620;
      return {
        start: T_PULL + rand() * 0.35 + (rand() < 0.25 ? rand() * 0.4 : 0),
        flee: 0.18 + rand() * 0.3,
        vx: Math.cos(ang) * speed,
        vy: Math.sin(ang) * speed,
        haul: 0.35 + rand() * 0.45,
        reel: 0.55 + rand() * 0.6,
        gravity: 300 + heavy * 1800,
        damping: 0.965 + rand() * 0.025,
        width: 0.5 + heavy * 4.5,
        style: styles3[Math.floor(rand() * 3)],
        spin: rand() < 0.5 ? -1 : 1,
      };
    });
    const endOf = (p: Pull) => p.start + p.flee + 0.1 + p.reel;
    const last = Math.max(...pulls.map(endOf));
    if (newest >= 0)
      pulls[newest] = { ...pulls[newest], start: last - 1.0, flee: 0.3, haul: 0.55, reel: 0.7, width: 5, style: 'whirl' };
    /* The last thread in sets off a shockwave from the dot; the canvas stays
       until it has run out. */
    const T_END = Math.max(...pulls.map(endOf)) + 0.15 + 0.75;

    const n = Math.max(3, Math.ceil(vLen / SEG) + 1);
    const ropes: Rope[] = lines.map(() => ({
      x: new Float32Array(n),
      y: new Float32Array(n),
      px: new Float32Array(n),
      py: new Float32Array(n),
      live: false,
      caught: false,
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

    /** One step of every rope that has been let go: Verlet, then lengths. */
    const step = (t: number) => {
      const [hx, hy] = dot();
      const rest = vLen / (n - 1);
      lines.forEach((l, i) => {
        const p = pulls[i];
        const r = ropes[i];
        if (r.gone || t < p.start) return;
        if (!r.live) {
          // Let go with a flick: every point already moving off.
          for (let k = 0; k < n; k++) {
            const y = top0 + (vLen * k) / (n - 1);
            r.x[k] = fieldX(l, y, t);
            r.y[k] = y;
            const kick = 0.75 + 0.5 * (k / (n - 1));
            r.px[k] = r.x[k] - p.vx * kick * DT;
            r.py[k] = r.y[k] - p.vy * kick * DT;
          }
          r.live = true;
        }
        const tc = p.start + p.flee;
        if (!r.caught && t >= tc) {
          r.caught = true;
          r.gx = r.x[0];
          r.gy = r.y[0];
        }
        // Its end, once caught, is dragged to the dot: slow to give, then fast.
        let fed = -1;
        let gx = 0;
        let gy = 0;
        if (r.caught) {
          const u = seg(t, tc, tc + p.haul) ** 2;
          gx = lerp(r.gx, hx, u);
          gy = lerp(r.gy, hy, u);
          fed = Math.floor((n - 1) * seg(t, tc + 0.1, tc + 0.1 + p.reel) ** 1.6);
          if (fed >= n - 1) {
            r.gone = true;
            beats.push({ at: t, k: 0.04 + p.width * 0.08 });
            return;
          }
        }
        const pinned = (k: number) => k <= fed;
        // The hold of the dot on everything else grows as it is reeled.
        const pull = r.caught ? 40 + 260 * seg(t, tc, tc + 0.1 + p.reel) ** 2 : 0;
        for (let k = 0; k < n; k++) {
          if (pinned(k)) continue;
          const vx = (r.x[k] - r.px[k]) * p.damping;
          const vy = (r.y[k] - r.py[k]) * p.damping;
          r.px[k] = r.x[k];
          r.py[k] = r.y[k];
          const dx = hx - r.x[k];
          const dy = hy - r.y[k];
          let ax = dx * pull * 0.05;
          let ay = dy * pull * 0.05 + p.gravity;
          if (r.caught) {
            const d = Math.hypot(dx, dy) || 1;
            if (p.style === 'whirl') {
              // Round and round the dot, tighter as it closes in.
              const sw = (9e5 / (d + 60)) * p.spin;
              ax += (-dy / d) * sw;
              ay += (dx / d) * sw;
            } else if (p.style === 'flutter') {
              // Flapping across its own length, like cloth in a draught.
              const f = 1500 * Math.sin(t * 9 + k * 0.16 + p.spin * 3);
              ax += (-dy / d) * f;
              ay += (dx / d) * f;
            }
          }
          r.x[k] += vx + ax * DT * DT;
          r.y[k] += vy + ay * DT * DT;
        }
        // Rubber, not string: the lengths give, so a hard yank stretches it.
        for (let it = 0; it < 4; it++) {
          if (fed >= 0) for (let k = 0; k <= fed; k++) ((r.x[k] = gx), (r.y[k] = gy));
          for (let k = 0; k < n - 1; k++) {
            const pa = pinned(k);
            const pb = pinned(k + 1);
            if (pa && pb) continue;
            const ex = r.x[k + 1] - r.x[k];
            const ey = r.y[k + 1] - r.y[k];
            const d = Math.hypot(ex, ey) || 1e-6;
            const diff = (0.45 * (d - rest)) / d;
            const wa = pa ? 0 : pb ? 1 : 0.5;
            const wb = pb ? 0 : pa ? 1 : 0.5;
            r.x[k] += ex * diff * wa;
            r.y[k] += ey * diff * wa;
            r.x[k + 1] -= ex * diff * wb;
            r.y[k + 1] -= ey * diff * wb;
          }
        }
        if (fed >= 0) for (let k = 0; k <= fed; k++) ((r.x[k] = gx), (r.y[k] = gy));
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

    /* A caught thread is drawn as a ribbon of rubber, not a line: where it is
       stretched it thins to a hair, where it goes slack it swells, the faster
       a stretch moves the thinner it gets, and as it twists its width turns
       over along its length. */
    const ribbon = (l: Line, p: Pull, r: Rope, pulled: number, t: number) => {
      const rest = vLen / (n - 1);
      // Everything already fed into the dot sits on one point: start there.
      let k0 = 0;
      while (k0 < n - 2 && r.x[k0 + 1] === r.x[k0] && r.y[k0 + 1] === r.y[k0]) k0++;
      const m = n - k0;
      if (m < 2) return;
      const L: [number, number][] = [];
      const Rr: [number, number][] = [];
      for (let j = 0; j < m; j++) {
        const k = k0 + j;
        const a = Math.max(k0, k - 1);
        const b = Math.min(n - 1, k + 1);
        let tx = r.x[b] - r.x[a];
        let ty = r.y[b] - r.y[a];
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl;
        ty /= tl;
        const len = tl / Math.max(1, b - a);
        const stretch = rest / Math.max(0.5, len);
        const speed = Math.hypot(r.x[k] - r.px[k], r.y[k] - r.py[k]) / DT;
        const twist = Math.abs(Math.cos(j * 0.21 + t * (3 + p.width) * p.spin + p.width * 4));
        const taper = Math.sin((Math.PI * (j + 0.5)) / m) ** 0.6;
        const w =
          lerp(1, p.width, pulled) *
          Math.min(2.6, stretch ** 1.6) *
          (1.5 / (1 + speed / 1500)) *
          (0.2 + 0.8 * twist) *
          (0.35 + 0.65 * taper);
        const hw = Math.max(0.12, w / 2);
        L.push([r.x[k] - ty * hw, r.y[k] + tx * hw]);
        Rr.push([r.x[k] + ty * hw, r.y[k] - tx * hw]);
      }
      const side = (pts: [number, number][], first: boolean) => {
        if (first) ctx.moveTo(pts[0][0], pts[0][1]);
        else ctx.lineTo(pts[0][0], pts[0][1]);
        for (let j = 1; j < pts.length - 1; j++) {
          ctx.quadraticCurveTo(pts[j][0], pts[j][1], (pts[j][0] + pts[j + 1][0]) / 2, (pts[j][1] + pts[j + 1][1]) / 2);
        }
        const e = pts[pts.length - 1];
        ctx.lineTo(e[0], e[1]);
      };
      ctx.beginPath();
      side(L, true);
      side(Rr.reverse(), false);
      ctx.closePath();
      // Ink at the free end, the accent where the dot has hold of it.
      const g = ctx.createLinearGradient(r.x[n - 1], r.y[n - 1], r.x[k0], r.y[k0]);
      g.addColorStop(0, l.color);
      g.addColorStop(0.55, accent);
      g.addColorStop(1, accent);
      ctx.globalAlpha = pulled < 1 ? 1 : l.weak ? 0.8 : 1;
      ctx.fillStyle = pulled < 1 ? l.color : g;
      if (pulled < 1) {
        ctx.globalAlpha = 1 - pulled;
        ctx.fill();
        ctx.fillStyle = g;
        ctx.globalAlpha = pulled * (l.weak ? 0.8 : 1);
      }
      ctx.fill();
      ctx.globalAlpha = 1;
    };

    const draw = (t: number) => {
      simulate(t);
      // The threads fade rather than vanish from frame to frame: each leaves
      // a short silk trail behind it.
      ctx.globalCompositeOperation = 'destination-out';
      // The field itself is drawn clean; trails only once the threads fly.
      ctx.fillStyle = t < T_PULL ? '#000' : 'rgba(0, 0, 0, 0.28)';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';

      // The page, behind: each strip opens as its thread goes, and what is
      // left of the cover thins out towards the end.
      vctx.clearRect(0, 0, W, H);
      vctx.fillStyle = bg;
      const fade = 1 - ease(seg(t, T_PULL + 0.9, T_END - 0.2));
      lines.forEach((l, i) => {
        const p = pulls[i];
        const a = fade * (1 - ease(seg(t, p.start + 0.05, p.start + 0.6)));
        if (a <= 0.01) return;
        const [x0, x1] = strips[i];
        vctx.globalAlpha = a;
        vctx.fillRect(x0, top0, x1 - x0 + 0.5, vLen);
      });
      vctx.globalAlpha = 1;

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
          ribbon(l, p, r, pulled, t);
          return;
        }
        ctx.lineWidth = lerp(1, p.width, pulled);
        ctx.lineCap = 'round';
        if (pulled < 1) {
          ctx.globalAlpha = 1 - pulled;
          ctx.strokeStyle = l.color;
          ctx.stroke();
        }
        if (pulled > 0) {
          // Ink at the free end, the accent where the dot has hold of it.
          const g = ctx.createLinearGradient(r.x[n - 1], r.y[n - 1], r.x[0], r.y[0]);
          g.addColorStop(0, l.color);
          g.addColorStop(0.55, accent);
          g.addColorStop(1, accent);
          ctx.globalAlpha = pulled * (l.weak ? 0.75 : 1);
          ctx.strokeStyle = g;
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      });

      // Each thread in sends a ripple out of the dot; the last, a shockwave.
      {
        const [hx, hy] = dot();
        const allIn = ropes.every((r) => r.gone);
        const lastAt = allIn ? Math.max(...beats.map((b) => b.at)) : Infinity;
        for (const b of beats) {
          const big = b.at === lastAt;
          for (let ring = 0; ring < (big ? 3 : 1); ring++) {
            const age = t - b.at - ring * 0.09;
            const life = big ? 0.75 : 0.45;
            if (age <= 0 || age >= life) continue;
            const s = easeOut(age / life);
            const reach = big ? Math.hypot(W, H) * 0.75 : 26 + b.k * 260;
            ctx.beginPath();
            ctx.arc(hx, hy, 4 + s * reach, 0, Math.PI * 2);
            ctx.lineWidth = (big ? 1.6 : 0.8) * (1 - s) + 0.3;
            ctx.globalAlpha = (1 - s) * (big ? 0.9 : 0.55);
            ctx.strokeStyle = accent;
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      }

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
  return createPortal(
    <>
      <canvas ref={veilRef} className={styles.canvas} aria-hidden />
      <canvas ref={ref} className={styles.canvas} aria-hidden />
    </>,
    host,
  );
}

'use client';

import { useMemo, useState } from 'react';
import { t } from '@/lib/site';
import { useLang } from '../useLang';
import { Fit } from './Fit';
import { textWidth, wrapText } from './text';
import styles from './Structure.module.css';

export type StructureNode = {
  id: string;
  label: string;
  /** Small mono line under the label — a role, a store type, a protocol. */
  sub?: string;
  col: number;
  row: number;
  /** Explanation shown in the panel when the node is focused. */
  note?: string;
  /** Draw with the accent wash — use for the piece the post is about. */
  accent?: boolean;
};

export type StructureEdge = {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
};

type Props = {
  nodes: StructureNode[];
  edges: StructureEdge[];
  hint?: string;
};

const LABEL = 11.5;
const SUB = 9.5;
const LABEL_LH = 14;
const SUB_LH = 12;
const HEAD = 6;

type Box = { x: number; y: number; cx: number; cy: number };
type Label = { x: number; y: number; anchor: 'start' | 'middle' };
type Route = {
  d: string;
  head: string;
  label: Label;
  /** Other places on the same curve the label could go, nearest first. */
  spare?: Label[];
};

/** An arrowhead whose tip is at (x, y), pointing along `dir`. */
const tip = (x: number, y: number, dir: 'l' | 'r' | 'u' | 'd') =>
  ({
    r: `M ${x} ${y} l ${-HEAD} -3.5 v 7 z`,
    l: `M ${x} ${y} l ${HEAD} -3.5 v 7 z`,
    d: `M ${x} ${y} l -3.5 ${-HEAD} h 7 z`,
    u: `M ${x} ${y} l -3.5 ${HEAD} h 7 z`,
  })[dir];

/**
 * The same graph in two orientations. Wide, columns run left to right as
 * authored. Narrow, the grid is transposed: columns become levels going down
 * and rows become lanes, so a four-column system is four short steps of
 * scrolling instead of four boxes squeezed into a phone.
 *
 * An edge that skips over a box in its own lane goes round the outside — drawn
 * straight, it ran behind the boxes in between and looked like it ended there.
 */
function layout(nodes: StructureNode[], edges: StructureEdge[], narrow: boolean) {
  const cols = Math.max(...nodes.map((n) => n.col)) + 1;
  const rows = Math.max(...nodes.map((n) => n.row)) + 1;
  const at = (id: string) => nodes.find((n) => n.id === id);

  /** Nothing further out than `n`, on that side, in its own column. */
  const clear = (n: StructureNode, side: 1 | -1) =>
    !nodes.some((o) => o.col === n.col && (o.row - n.row) * side > 0);
  /** Which side a skipping edge can go round, or 0 when it has to cross. */
  const around = (e: StructureEdge): 1 | -1 | 0 => {
    const a = at(e.from);
    const b = at(e.to);
    if (!a || !b || Math.abs(a.col - b.col) < 2) return 0;
    if (!narrow) {
      const [lo, hi] = [Math.min(a.col, b.col), Math.max(a.col, b.col)];
      const blocked = nodes.some((n) => n.row === a.row && n.col > lo && n.col < hi);
      if (a.row !== b.row || !blocked) return 0;
    }
    if (clear(a, 1) && clear(b, 1)) return 1;
    if (clear(a, -1) && clear(b, -1)) return -1;
    return 0;
  };
  const sides = edges.map(around);
  const gutter = narrow ? 16 : 24;
  const before = sides.includes(-1) ? gutter : 0;
  const after = sides.includes(1) ? gutter : 0;

  const W = narrow ? 316 : 760;
  const PAD = narrow ? 2 : 12;
  const laneGap = rows > 2 ? 12 : 64;
  const nodeW = narrow
    ? Math.min(132, (W - PAD * 2 - before - after - (rows - 1) * laneGap) / rows)
    : 132;

  const text = new Map(
    nodes.map((n) => [
      n.id,
      {
        label: wrapText(n.label, LABEL, nodeW - 10),
        sub: n.sub ? wrapText(n.sub, SUB, nodeW - 10) : [],
      },
    ]),
  );
  const nodeH = Math.max(
    narrow ? 44 : 50,
    ...[...text.values()].map((l) => l.label.length * LABEL_LH + l.sub.length * SUB_LH + 18),
  );

  const span = W - PAD * 2 - nodeW - (narrow ? before + after : 0);
  const step = span / Math.max(1, (narrow ? rows : cols) - 1);
  const levelGap = narrow ? 42 : 40;
  const H = narrow
    ? PAD * 2 + cols * nodeH + (cols - 1) * levelGap
    : PAD * 2 + before + after + rows * nodeH + (rows - 1) * levelGap;

  const pos = new Map<string, Box>();
  for (const n of nodes) {
    const x = narrow ? PAD + before + n.row * step : PAD + (cols > 1 ? n.col * step : 0);
    const y = narrow ? PAD + n.col * (nodeH + levelGap) : PAD + before + n.row * (nodeH + levelGap);
    pos.set(n.id, { x, y, cx: x + nodeW / 2, cy: y + nodeH / 2 });
  }

  const route = (e: StructureEdge, side: 1 | -1 | 0): Route | null => {
    const a = pos.get(e.from);
    const b = pos.get(e.to);
    if (!a || !b) return null;

    if (side && narrow) {
      const face = (n: Box) => (side > 0 ? n.x + nodeW : n.x);
      const gx = side > 0 ? W - PAD - 2 : PAD + 2;
      // The label sits on whichever of the two horizontal runs has room.
      const run = Math.abs(gx - face(a)) >= Math.abs(gx - face(b)) ? a : b;
      return {
        d: `M ${face(a)} ${a.cy} H ${gx} V ${b.cy} H ${face(b) + side * HEAD}`,
        head: tip(face(b), b.cy, side > 0 ? 'l' : 'r'),
        label: { x: (gx + face(run)) / 2, y: run.cy - 7, anchor: 'middle' },
      };
    }
    if (side) {
      const face = (n: Box) => (side > 0 ? n.y + nodeH : n.y);
      const gy = side > 0 ? H - PAD : PAD;
      return {
        d: `M ${a.cx} ${face(a)} V ${gy} H ${b.cx} V ${face(b) + side * HEAD}`,
        head: tip(b.cx, face(b), side > 0 ? 'u' : 'd'),
        label: { x: (a.cx + b.cx) / 2, y: gy - 7, anchor: 'middle' },
      };
    }
    if (Math.abs(a.cy - b.cy) < 1) {
      const dir = b.cx > a.cx ? 1 : -1;
      const x1 = dir > 0 ? a.x + nodeW : a.x;
      const x2 = dir > 0 ? b.x : b.x + nodeW;
      return {
        d: `M ${x1} ${a.cy} H ${x2 - dir * HEAD}`,
        head: tip(x2, b.cy, dir > 0 ? 'r' : 'l'),
        label: { x: (x1 + x2) / 2, y: a.cy - 7, anchor: 'middle' },
      };
    }
    const down = b.cy > a.cy;
    const y1 = down ? a.y + nodeH : a.y;
    const y2 = down ? b.y : b.y + nodeH;
    const mid = (y1 + y2) / 2;
    const end = y2 + (down ? -HEAD : HEAD);
    /** A point on the curve drawn below, for a label to sit on. */
    const on = (k: number): Label => {
      const near = (1 - k) ** 2 * (1 + 2 * k);
      const ends = (1 - k) ** 3 * y1 + k ** 3 * y2;
      return {
        x: a.cx * near + b.cx * (1 - near),
        y: ends + 3 * k * (1 - k) * mid - 4,
        anchor: 'middle',
      };
    };
    let label = on(0.5);
    if (narrow) {
      // Beside the line, not on it. Curves are labelled at their outer end,
      // where the lanes are apart; a straight drop is labelled at its middle.
      if (Math.abs(a.cx - b.cx) < 1) label = { x: a.cx + 7, y: mid + 3, anchor: 'start' };
      else if (b.cx > a.cx) label = { x: b.cx + 6, y: end + (down ? -4 : 10), anchor: 'start' };
      else label = { x: a.cx + 6, y: y1 + (down ? 14 : -8), anchor: 'start' };
      label.x = Math.min(label.x, W - textWidth(e.label ?? '', SUB));
    }
    return {
      d: `M ${a.cx} ${y1} C ${a.cx} ${mid}, ${b.cx} ${mid}, ${b.cx} ${end}`,
      head: tip(b.cx, y2, down ? 'd' : 'u'),
      label,
      spare: narrow || a.cx === b.cx ? undefined : [0.35, 0.65, 0.25, 0.75].map(on),
    };
  };

  // Two curves can cross at their middles, and their labels then print on top
  // of each other. The later one slides along its own curve until it is clear.
  const routes = edges.map((e, i) => route(e, sides[i]));
  const placed: { x: number; y: number; w: number }[] = [];
  const order = edges.map((_, i) => i).sort((i, j) => +!!routes[i]?.spare - +!!routes[j]?.spare);
  for (const i of order) {
    const r = routes[i];
    const name = edges[i].label;
    if (!r || !name) continue;
    const w = textWidth(name, SUB);
    const left = (l: Label) => (l.anchor === 'middle' ? l.x - w / 2 : l.x);
    const free = (l: Label) =>
      placed.every(
        (p) => left(l) > p.x + p.w + 6 || left(l) + w + 6 < p.x || Math.abs(l.y - p.y) > SUB_LH,
      );
    if (!free(r.label)) r.label = r.spare?.find(free) ?? r.label;
    placed.push({ x: left(r.label), y: r.label.y, w });
  }

  return { W, H, nodeW, nodeH, pos, text, routes };
}

export function Structure({ nodes, edges, hint }: Props) {
  const lang = useLang();
  const [focus, setFocus] = useState<string | null>(null);
  const wide = useMemo(() => layout(nodes, edges, false), [nodes, edges]);
  const narrow = useMemo(() => layout(nodes, edges, true), [nodes, edges]);

  // An edge is lit when the focused node sits at either end.
  const edgeClass = (e: StructureEdge) => {
    if (focus === null) return undefined;
    return e.from === focus || e.to === focus ? styles.lit : styles.faded;
  };
  const neighbours = useMemo(() => {
    if (!focus) return new Set<string>();
    const s = new Set<string>([focus]);
    for (const e of edges) {
      if (e.from === focus) s.add(e.to);
      if (e.to === focus) s.add(e.from);
    }
    return s;
  }, [focus, edges]);

  const focused = nodes.find((n) => n.id === focus);

  const draw = (g: ReturnType<typeof layout>) => (
    <svg
      className={styles.svg}
      viewBox={`0 0 ${g.W} ${g.H}`}
      role="group"
      aria-label={t.structure[lang]}
    >
      {edges.map((e, i) => {
        const r = g.routes[i];
        if (!r) return null;
        return (
          <g key={i} className={edgeClass(e)}>
            <path className={styles.edge} d={r.d} strokeDasharray={e.dashed ? '4 4' : undefined} />
            <path className={styles.edgeHead} d={r.head} />
          </g>
        );
      })}

      {/* After every line, so a later edge never runs through a label. */}
      {edges.map((e, i) => {
        const at = g.routes[i]?.label;
        if (!at || !e.label) return null;
        return (
          <g key={i} className={edgeClass(e)}>
            <text className={styles.edgeLabel} x={at.x} y={at.y} textAnchor={at.anchor}>
              {e.label}
            </text>
          </g>
        );
      })}

      {nodes.map((n) => {
        const p = g.pos.get(n.id)!;
        const { label, sub } = g.text.get(n.id)!;
        const top = p.cy - (label.length * LABEL_LH + sub.length * SUB_LH) / 2;
        const dim = focus !== null && !neighbours.has(n.id);
        return (
          <g
            key={n.id}
            className={[
              styles.node,
              focus === n.id ? styles.lit : '',
              dim ? styles.faded : '',
            ].join(' ')}
            role="button"
            aria-label={[n.label, n.sub, n.note].filter(Boolean).join('. ')}
            tabIndex={0}
            onMouseEnter={() => setFocus(n.id)}
            onFocus={() => setFocus(n.id)}
            onClick={() => setFocus(n.id)}
          >
            <rect
              className={`${styles.nodeBox} ${n.accent ? styles.accentBox : ''}`}
              x={p.x}
              y={p.y}
              width={g.nodeW}
              height={g.nodeH}
              rx={8}
            />
            {label.map((line, i) => (
              <text
                key={i}
                className={styles.nodeLabel}
                x={p.cx}
                y={top + i * LABEL_LH + 11}
                textAnchor="middle"
              >
                {line}
              </text>
            ))}
            {sub.map((line, i) => (
              <text
                key={i}
                className={styles.nodeSub}
                x={p.cx}
                y={top + label.length * LABEL_LH + i * SUB_LH + 9.5}
                textAnchor="middle"
              >
                {line}
              </text>
            ))}
          </g>
        );
      })}
    </svg>
  );

  return (
    <figure className={styles.wrap} onMouseLeave={() => setFocus(null)}>
      <div className={styles.stage}>
        <Fit>{(isNarrow) => draw(isNarrow ? narrow : wide)}</Fit>
      </div>

      <div className={styles.detail}>
        {focused?.note ? (
          <p className={styles.detailBody} key={focused.id}>
            <span className={styles.detailName}>{focused.label}</span>
            {focused.note}
          </p>
        ) : (
          <p className={styles.hint}>{hint ?? t.structureHint[lang]}</p>
        )}
      </div>
    </figure>
  );
}

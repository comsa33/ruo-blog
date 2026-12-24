'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { t } from '@/lib/site';
import { useLang } from '../useLang';
import { Fit } from './Fit';
import { textWidth, wrapText } from './text';
import styles from './Sequence.module.css';

export type SequenceStep = {
  /** Actor name, must match one entry in `actors`. */
  from: string;
  to: string;
  label: string;
  /** Prose shown under the diagram while this step is current. */
  note?: string;
  /** Dashed line — a signal or async hand-off rather than a call. */
  async?: boolean;
};

type Props = {
  actors: string[];
  steps: SequenceStep[];
  caption?: string;
  /** Advance automatically until the reader interacts. */
  autoPlay?: boolean;
};

const ACTOR = 11;
const MSG = 10.5;
/** Baseline offset of a message label above its arrow. */
const LABEL_DY = 9;
/** Length of the arrowhead. The shaft stops exactly where the head begins. */
const HEAD = 7;

/**
 * Wide, a message label sits between its two lifelines. On a phone the lanes
 * are 60–100px and the label is often longer, so it is centred on its arrow,
 * kept inside the drawing, and wrapped if it is wider than the whole of it.
 */
function layout(actors: string[], steps: SequenceStep[], narrow: boolean) {
  const W = narrow ? 326 : 760;
  const PAD = narrow ? 0 : 16;
  const GAP = narrow ? 50 : 56;
  const selfW = narrow ? 28 : 46;
  const lane = (W - PAD * 2) / actors.length;
  const boxW = Math.min(lane - (narrow ? 3 : 10), 132);
  const names = actors.map((a) => wrapText(a, ACTOR, boxW - 8));
  const headH = Math.max(30, Math.max(...names.map((n) => n.length)) * 13 + 14);
  const x = (name: string) => PAD + (actors.indexOf(name) + 0.5) * lane;

  // The first label sits above its arrow, so the arrow has to clear both the
  // label and the actor boxes.
  let y = headH + 36;
  const messages = steps.map((s, i) => {
    const lines = narrow ? wrapText(s.label, MSG, W - 8) : [s.label];
    // Only a label that wrapped needs more room above its arrow.
    y += (i ? GAP : 0) + (lines.length - 1) * 13;
    const x1 = x(s.from);
    const x2 = x(s.to);
    const self = s.from === s.to;
    const dir = x2 >= x1 ? 1 : -1;
    // The shaft stops at the base of the head so that the tip — not the
    // base — lands on the target lifeline. Leaving the 5px gap that was
    // here before made every arrow look short of its mark.
    const d = self
      ? `M ${x1} ${y} h ${selfW} v 18 h ${-(selfW - HEAD)}`
      : `M ${x1} ${y} H ${x2 - dir * HEAD}`;
    const half = Math.max(...lines.map((l) => textWidth(l, MSG))) / 2;
    const centre = self ? x1 + selfW / 2 : (x1 + x2) / 2;
    const beside = self && !narrow;
    return {
      ...s,
      y,
      x1,
      x2,
      self,
      dir,
      d,
      len: self ? selfW * 2 + 18 : Math.abs(x2 - x1),
      lines,
      textX: beside
        ? x1 + selfW + 8
        : narrow
          ? Math.min(W - half - 2, Math.max(half + 2, centre))
          : centre,
      anchor: beside ? ('start' as const) : ('middle' as const),
      hitW: Math.abs(x2 - x1) + (self ? selfW + (narrow ? 40 : 90) : 20),
    };
  });
  return { W, H: y + GAP + 18, GAP, boxW, headH, names, x, messages };
}

export function Sequence({ actors, steps, caption, autoPlay = false }: Props) {
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(autoPlay);

  const lang = useLang();
  const wide = useMemo(() => layout(actors, steps, false), [actors, steps]);
  const narrow = useMemo(() => layout(actors, steps, true), [actors, steps]);

  const go = useCallback(
    (n: number) => {
      setPlaying(false);
      setCurrent(Math.max(0, Math.min(steps.length - 1, n)));
    },
    [steps.length],
  );

  // Auto-play stops at the end and never loops: looping animation next to prose
  // is a distraction, and the reader has already seen the whole sequence.
  useEffect(() => {
    if (!playing) return;
    if (current >= steps.length - 1) {
      setPlaying(false);
      return;
    }
    const id = setTimeout(() => setCurrent((c) => c + 1), 1400);
    return () => clearTimeout(id);
  }, [playing, current, steps.length]);

  const active = steps[current];

  const draw = ({ W, H, GAP, boxW, headH, names, x, messages }: ReturnType<typeof layout>) => (
    <svg
      className={styles.svg}
      viewBox={`0 0 ${W} ${H}`}
      role="img"
      aria-label={caption ?? t.sequence[lang]}
    >
      {/* actors + lifelines */}
      {actors.map((a, n) => {
        const cx = x(a);
        const isActive = active && (active.from === a || active.to === a);
        return (
          <g key={a} className={isActive ? styles.actorActive : undefined}>
            <rect
              className={styles.actorBox}
              x={cx - boxW / 2}
              y={4}
              width={boxW}
              height={headH}
              rx={6}
            />
            {names[n].map((line, k) => (
              <text
                key={k}
                className={styles.actorLabel}
                // A single long word cannot wrap; it is set to fit its box instead.
                style={{ fontSize: Math.min(ACTOR, (ACTOR * (boxW - 3)) / textWidth(line, ACTOR)) }}
                x={cx}
                y={4 + headH / 2 + 4 + (k - (names[n].length - 1) / 2) * 13}
                textAnchor="middle"
              >
                {line}
              </text>
            ))}
            <line className={styles.lifeline} x1={cx} y1={headH + 6} x2={cx} y2={H - 8} />
          </g>
        );
      })}

      {/* messages */}
      {messages.map((g, i) => {
        const isCurrent = i === current;
        return (
          <g
            key={`${i}-${isCurrent}`}
            className={[styles.msg, isCurrent ? styles.current : styles.dim].join(' ')}
            style={{ '--len': g.len } as React.CSSProperties}
            onClick={() => go(i)}
          >
            <path
              className={styles.msgLine}
              d={g.d}
              strokeDasharray={g.async && !isCurrent ? '4 4' : undefined}
            />
            <path
              className={styles.msgHead}
              d={
                g.self
                  ? // tip on the lifeline, pointing back at it
                    `M ${g.x1} ${g.y + 18} l ${HEAD} -3.5 v 7 z`
                  : `M ${g.x2} ${g.y} l ${-g.dir * HEAD} -3.5 v 7 z`
              }
            />
            {g.lines.map((line, k) => (
              <text
                key={k}
                className={styles.msgLabel}
                x={g.textX}
                y={g.y - LABEL_DY - (g.lines.length - 1 - k) * 13}
                textAnchor={g.anchor}
              >
                {line}
              </text>
            ))}
            {/* Invisible hit area so thin arrows are still easy to click. */}
            <rect
              x={Math.min(g.x1, g.x2) - 10}
              y={g.y - 20}
              width={g.hitW}
              height={GAP - 8}
              fill="transparent"
            />
          </g>
        );
      })}
    </svg>
  );

  return (
    <figure className={styles.wrap}>
      <div className={styles.stage}>
        <Fit>{(isNarrow) => draw(isNarrow ? narrow : wide)}</Fit>
      </div>

      <div className={styles.bar}>
        <button
          className={styles.btn}
          onClick={() => go(current - 1)}
          disabled={current === 0}
          aria-label={t.prevStep[lang]}
        >
          ←
        </button>
        <button
          className={styles.btn}
          onClick={() => go(current + 1)}
          disabled={current === steps.length - 1}
          aria-label={t.nextStep[lang]}
        >
          →
        </button>
        <button
          className={styles.btn}
          onClick={() => {
            if (current >= steps.length - 1) setCurrent(0);
            setPlaying((p) => !p);
          }}
          aria-label={playing ? t.pause[lang] : t.play[lang]}
        >
          {playing ? '❙❙' : '▶'}
        </button>

        <div className={styles.ticks}>
          {steps.map((_, i) => (
            <button
              key={i}
              className={`${styles.tick} ${i === current ? styles.tickOn : ''}`}
              onClick={() => go(i)}
              aria-label={`${t.step[lang]} ${i + 1}`}
              aria-current={i === current ? 'step' : undefined}
            />
          ))}
        </div>

        <span className={styles.counter}>
          {current + 1} / {steps.length}
        </span>
      </div>

      {active?.note && (
        <div className={styles.note}>
          <p className={styles.noteBody} key={current}>
            <span className={styles.noteLabel}>{String(current + 1).padStart(2, '0')}</span>
            {active.note}
          </p>
        </div>
      )}
    </figure>
  );
}

/**
 * Text measuring for the SVG diagrams. SVG does not wrap, and measuring in the
 * browser would mean drawing twice, so the width is estimated: the labels are
 * set in the mono face, where a Latin glyph is 0.6em and a CJK one a full em.
 */
function isWide(ch: string): boolean {
  const c = ch.codePointAt(0) ?? 0;
  // Hangul jamo · CJK and kana · Hangul syllables · full-width forms
  return (
    (c >= 0x1100 && c <= 0x11ff) ||
    (c >= 0x2e80 && c <= 0x9fff) ||
    (c >= 0xac00 && c <= 0xd7af) ||
    (c >= 0xff00 && c <= 0xff60)
  );
}

export function textWidth(text: string, size: number): number {
  let w = 0;
  for (const ch of text) w += isWide(ch) ? size : size * 0.6;
  return w;
}

/** Break at spaces so every line fits `max`. A single long word is left whole. */
export function wrapText(text: string, size: number, max: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines[lines.length - 1];
    if (last !== undefined && textWidth(`${last} ${word}`, size) <= max) {
      lines[lines.length - 1] = `${last} ${word}`;
    } else {
      lines.push(word);
    }
  }
  return lines;
}

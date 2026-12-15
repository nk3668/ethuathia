/**
 * Deep water's mark (ETH-254, docs/VISUAL-DESIGN.md §4.6): `≈` is drawn as two canvas waves, not as
 * text, because it is not in the bundled font subsets and a system-font fallback would differ by
 * machine. The geometry is in unit coordinates (0 to 1 across the cell), shared by the canvas theme
 * and the offline SVG icon (`WavesIcon`), so both look the same.
 */

/** Glyph character that is drawn as waves instead of text. */
export const WAVES_CHAR = '≈';

/** Deep water's color. */
export const DEEP_WATER_COLOR = '#2f6fb0';

/** One wave: start, two quadratic curves (control point, end point), all in unit coordinates. */
export interface WaveShape {
  start: readonly [number, number];
  curves: readonly [readonly [number, number, number, number], readonly [number, number, number, number]];
}

const AMPLITUDE = 0.12;

function wave(y: number): WaveShape {
  return {
    start: [0.14, y],
    curves: [
      [0.32, y - AMPLITUDE * 2, 0.5, y],
      [0.68, y + AMPLITUDE * 2, 0.86, y],
    ],
  };
}

/** The two waves, upper then lower. */
export const WAVES: readonly WaveShape[] = [wave(0.42), wave(0.64)];

/** The SVG path data of both waves in a `size` x `size` box (the icon scales to its box). */
export function wavesPath(size: number): string {
  const f = (n: number) => Math.round(n * size * 100) / 100;
  return WAVES.map(
    (w) => `M${f(w.start[0])} ${f(w.start[1])}` + w.curves.map((c) => ` Q${f(c[0])} ${f(c[1])} ${f(c[2])} ${f(c[3])}`).join(''),
  ).join(' ');
}

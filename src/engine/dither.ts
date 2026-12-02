/** 4×4 ordered-dither matrix, the same one tools/scene.py uses. */
const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const;

/**
 * Whether the pixel at (x, y) should take the "second" colour at blend ratio `t` (0..1).
 *
 * The palette has no in-between shades and nothing is drawn semi-transparent, so gradual
 * changes are expressed as the share of pixels that switch: at t = 0.5 half of them do,
 * in a fixed, even pattern. Matches `dither()` in tools/scene.py.
 */
export function ditherOn(x: number, y: number, t: number): boolean {
  const row = BAYER_4X4[((y % 4) + 4) % 4]!;
  return t * 16 > row[((x % 4) + 4) % 4]! + 0.5;
}

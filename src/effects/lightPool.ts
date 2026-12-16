import { ditherOn } from "../engine/dither";
import type { FrameBuffer } from "../engine/framebuffer";
import type { PaletteIndex } from "../engine/types";

/** For each colour a light may fall on, the lighter colour it shows there. */
export type LightenMap = ReadonlyMap<PaletteIndex, PaletteIndex>;

/**
 * Lights one pixel of a pool of light from a small source (a flame, a bulb).
 *
 * There is no blending in a palette picture, so light is a dithered share of pixels
 * swapped for a lighter colour: `amount` (0..1) is that share. Colours missing from the
 * map stay as they are, which keeps the light off things it should not reach.
 */
export function lightPixel(frame: FrameBuffer, x: number, y: number, amount: number, lighten: LightenMap): void {
  if (amount <= 0 || !ditherOn(x, y, amount)) return;
  const behind = frame.indexAt(x, y);
  const lighter = behind === undefined ? undefined : lighten.get(behind);
  if (lighter !== undefined) frame.plot(x, y, lighter);
}

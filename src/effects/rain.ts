import type { FrameBuffer } from "../engine/framebuffer";
import { Random, wrap } from "../engine/random";
import type { Effect, PaletteIndex, Rect } from "../engine/types";

export interface RainOptions {
  /** Rain is drawn only inside this rect and wraps around its edges. */
  readonly area: Rect;
  readonly dropCount: number;
  /** Falling speed of each drop is picked from these, in pixels per second. */
  readonly fallSpeeds: readonly [number, ...number[]];
  /** Horizontal pixels moved per pixel fallen (negative = drifts left). */
  readonly drift: number;
  /** Streak length in pixels, counted from the head upwards. */
  readonly length: number;
  /**
   * The streak has no colour of its own: each pixel takes the colour behind it and swaps
   * it for a slightly lighter one from this map. With no transparency in the palette, this
   * is what makes the rain read as faint everywhere, neither vanishing into a sky of its own
   * colour nor standing out as a solid line. Pixels over colours not in the map (window
   * lights, or a streak already drawn) are left alone.
   */
  readonly lighten: ReadonlyMap<PaletteIndex, PaletteIndex>;
  /**
   * How far the streak leans per pixel up its length. Kept separate from `drift`
   * because scene.py leans the tail the same way the drop drifts.
   */
  readonly lean: number;
  readonly seed: number;
}

interface Drop {
  /** Position at time 0, relative to the area. */
  readonly startX: number;
  readonly startY: number;
  readonly fallSpeed: number;
}

/** Thin falling streaks, as seen through a window. */
export function createRain(options: RainOptions): Effect {
  const { area, dropCount, fallSpeeds, drift, length, lighten, lean, seed } = options;
  const random = new Random(seed);
  const drops: Drop[] = Array.from({ length: dropCount }, () => ({
    startX: random.float(0, area.w),
    startY: random.float(0, area.h),
    fallSpeed: random.pick(fallSpeeds),
  }));
  let elapsedSeconds = 0;

  const lightenClipped = (frame: FrameBuffer, x: number, y: number): void => {
    if (x < area.x || x >= area.x + area.w || y < area.y || y >= area.y + area.h) {
      return;
    }
    const behind = frame.indexAt(x, y);
    const lighter = behind === undefined ? undefined : lighten.get(behind);
    if (lighter !== undefined) {
      frame.plot(x, y, lighter);
    }
  };

  return {
    update(step) {
      elapsedSeconds += step;
    },
    draw(frame) {
      for (const drop of drops) {
        const fallen = drop.fallSpeed * elapsedSeconds;
        const headX = area.x + Math.floor(wrap(drop.startX + fallen * drift, area.w));
        const headY = area.y + Math.floor(wrap(drop.startY + fallen, area.h));
        for (let k = 0; k < length; k++) {
          lightenClipped(frame, headX - Math.floor(k * lean), headY - k);
        }
      }
    },
  };
}

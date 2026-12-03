import type { FrameBuffer } from "../engine/framebuffer";
import { ditherOn } from "../engine/dither";
import { Random, wrap } from "../engine/random";
import type { Effect, PaletteIndex, Rect } from "../engine/types";

export interface RainOptions {
  /** Rain is drawn only inside this rect and wraps around its edges. */
  readonly area: Rect;
  readonly dropCount: number;
  /** Falling speed of each drop is picked from these, in pixels per second. */
  readonly fallSpeeds: readonly [number, ...number[]];
  /**
   * Horizontal pixels moved per pixel fallen (negative = drifts left). Streaks are drawn
   * along this same slope, so they always point the way the rain is falling.
   */
  readonly drift: number;
  /** Each streak's length in pixels (head upwards) is picked between these, inclusive. */
  readonly length: { readonly min: number; readonly max: number };
  /**
   * Share of the streak, at its upper end, that thins out towards the tip (0 = a hard end,
   * 1 = fading along the whole length). Thinned with the Bayer dither, as the palette has no
   * in-between shades, so a long streak still reads as a light trace rather than a bar.
   */
  readonly taper: number;
  /**
   * The streak has no colour of its own: each pixel takes the colour behind it and swaps
   * it for a slightly lighter one from this map. With no transparency in the palette, this
   * is what makes the rain read as faint everywhere, neither vanishing into a sky of its own
   * colour nor standing out as a solid line. Pixels over colours not in the map (window
   * lights, or a streak already drawn) are left alone.
   */
  readonly lighten: ReadonlyMap<PaletteIndex, PaletteIndex>;
  readonly seed: number;
}

interface Drop {
  /** Position at time 0, relative to the area. */
  readonly startX: number;
  readonly startY: number;
  readonly fallSpeed: number;
  readonly length: number;
}

/** Thin falling streaks, as seen through a window. */
export function createRain(options: RainOptions): Effect {
  const { area, dropCount, fallSpeeds, drift, length, taper, lighten, seed } = options;
  const random = new Random(seed);
  const drops: Drop[] = Array.from({ length: dropCount }, () => ({
    startX: random.float(0, area.w),
    startY: random.float(0, area.h),
    fallSpeed: random.pick(fallSpeeds),
    length: random.int(length.min, length.max),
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
        // Kept unrounded so every pixel of the streak is placed on the exact path.
        const headX = area.x + wrap(drop.startX + fallen * drift, area.w);
        const headY = area.y + Math.floor(wrap(drop.startY + fallen, area.h));
        // Pixels from here up to the tip thin out, fewer and fewer towards the end.
        const taperStart = drop.length * (1 - taper);
        for (let k = 0; k < drop.length; k++) {
          // The streak trails behind the head: k pixels higher, and back where the drop
          // was k pixels of fall ago, i.e. against the drift.
          const x = Math.floor(headX - k * drift);
          const y = headY - k;
          if (k >= taperStart && !ditherOn(x, y, (drop.length - k) / (drop.length - taperStart))) {
            continue;
          }
          lightenClipped(frame, x, y);
        }
      }
    },
  };
}

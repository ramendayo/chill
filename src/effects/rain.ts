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
  /** Streak colours from the head upwards; the streak is as long as this list. */
  readonly streakColors: readonly PaletteIndex[];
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
  const { area, dropCount, fallSpeeds, drift, streakColors, lean, seed } = options;
  const random = new Random(seed);
  const drops: Drop[] = Array.from({ length: dropCount }, () => ({
    startX: random.float(0, area.w),
    startY: random.float(0, area.h),
    fallSpeed: random.pick(fallSpeeds),
  }));
  let elapsedSeconds = 0;

  const plotClipped = (frame: FrameBuffer, x: number, y: number, color: PaletteIndex): void => {
    if (x >= area.x && x < area.x + area.w && y >= area.y && y < area.y + area.h) {
      frame.plot(x, y, color);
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
        streakColors.forEach((color, k) => {
          plotClipped(frame, headX - Math.floor(k * lean), headY - k, color);
        });
      }
    },
  };
}

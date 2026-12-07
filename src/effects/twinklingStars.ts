import { Random } from "../engine/random";
import type { Effect, PaletteIndex, Point } from "../engine/types";

export interface Star extends Point {
  readonly color: PaletteIndex;
}

export interface TwinklingStarsOptions {
  readonly stars: readonly Star[];
  /**
   * Stars only show over these colours. Drawn after the picture, this hides the ones
   * behind trees or the moon without the picture having to leave holes for them.
   */
  readonly skyColors: ReadonlySet<PaletteIndex>;
  /** What a star dims to; a star whose own colour this is drops out for a moment instead. */
  readonly dimColor: PaletteIndex;
  /** Slowest and quickest twinkle, in cycles per second. Each star gets its own pace. */
  readonly cyclesPerSecond: { readonly min: number; readonly max: number };
  readonly seed: number;
}

/** Stars that every now and then dim for a moment, each at its own pace. */
export function createTwinklingStars(options: TwinklingStarsOptions): Effect {
  const { skyColors, dimColor } = options;
  const random = new Random(options.seed);
  const stars = options.stars.map((star) => ({
    ...star,
    speed: random.float(options.cyclesPerSecond.min, options.cyclesPerSecond.max) * Math.PI * 2,
    phase: random.float(0, Math.PI * 2),
  }));
  let elapsedSeconds = 0;

  return {
    update(step) {
      elapsedSeconds += step;
    },
    draw(frame) {
      for (const star of stars) {
        const background = frame.indexAt(star.x, star.y);
        if (background === undefined || !skyColors.has(background)) continue;
        // Mostly steady: only the bottom quarter of the wave counts as a dip.
        const dipping = Math.sin(elapsedSeconds * star.speed + star.phase) < -0.7;
        if (!dipping) frame.plot(star.x, star.y, star.color);
        else if (star.color !== dimColor) frame.plot(star.x, star.y, dimColor);
      }
    },
  };
}

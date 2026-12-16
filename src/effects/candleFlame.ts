import { ditherOn } from "../engine/dither";
import { Random } from "../engine/random";
import type { Effect, PaletteIndex, Point } from "../engine/types";

export interface CandleFlameOptions {
  /** Bottom pixel of the flame, just above the wick. */
  readonly base: Point;
  readonly colors: {
    /** The bright body of the flame. */
    readonly core: PaletteIndex;
    /** Its tip, a little less bright. */
    readonly tip: PaletteIndex;
    /** The wisp of smoke after it is blown out, from where it rises to where it fades. */
    readonly smoke: readonly [PaletteIndex, PaletteIndex];
  };
  /**
   * A faint glow on what is right around the flame: each colour in the map is swapped for
   * a lighter one on a dithered share of pixels, more of them nearer the flame.
   */
  readonly glow: { readonly radius: number; readonly strength: number; readonly lighten: ReadonlyMap<PaletteIndex, PaletteIndex> };
  /** Seconds between changes in the flame's height and lean, picked between these. */
  readonly flickerSeconds: { readonly min: number; readonly max: number };
  /** How long the smoke rises after the flame is blown out. */
  readonly smokeSeconds: number;
  readonly seed: number;
}

export interface CandleFlame extends Effect {
  readonly isLit: boolean;
  /** Blows the flame out (with a wisp of smoke) or lights it again. */
  toggle(): void;
}

/** A small candle flame that flickers, lightens its surroundings, and can be blown out. */
export function createCandleFlame(options: CandleFlameOptions): CandleFlame {
  const { base, colors, glow, flickerSeconds, smokeSeconds } = options;
  const random = new Random(options.seed);
  let lit = true;
  // The flame is 3 px tall with a 1 px tip that comes and goes, leaning a pixel either way.
  let height = 3;
  let lean = 0;
  let glowLevel = 1;
  let untilFlicker = 0;
  /** Seconds since the flame was blown out, while the smoke still shows. */
  let smokeAge: number | undefined;

  const flicker = (): void => {
    height = random.pick([3, 4, 4, 4]);
    // Mostly upright: a draught only now and then.
    lean = random.pick([0, 0, 0, -1, 1]);
    glowLevel = random.float(0.75, 1);
    untilFlicker = random.float(flickerSeconds.min, flickerSeconds.max);
  };

  return {
    get isLit() {
      return lit;
    },
    update(step) {
      if (smokeAge !== undefined) {
        smokeAge += step;
        if (smokeAge > smokeSeconds) smokeAge = undefined;
      }
      if (!lit) return;
      untilFlicker -= step;
      if (untilFlicker <= 0) flicker();
    },
    draw(frame) {
      if (lit) {
        for (let y = base.y - glow.radius; y <= base.y + glow.radius; y++) {
          for (let x = base.x - glow.radius; x <= base.x + glow.radius; x++) {
            const closeness = 1 - Math.hypot(x - base.x, (y - base.y) * 0.8) / glow.radius;
            if (closeness <= 0 || !ditherOn(x, y, closeness * glow.strength * glowLevel)) continue;
            const behind = frame.indexAt(x, y);
            const lighter = behind === undefined ? undefined : glow.lighten.get(behind);
            if (lighter !== undefined) frame.plot(x, y, lighter);
          }
        }
        for (let k = 0; k < height; k++) {
          // Only the upper part leans, as a flame bends from its root.
          const x = base.x + (k >= 2 ? lean : 0);
          frame.plot(x, base.y - k, k === height - 1 && height > 3 ? colors.tip : colors.core);
        }
      }
      if (smokeAge !== undefined) {
        const progress = smokeAge / smokeSeconds;
        // A thin thread rising and curling, thinning out from the bottom as it lifts away.
        const top = Math.floor(progress * 14);
        for (let k = 0; k < 10; k++) {
          const rise = top + k;
          const y = base.y - rise;
          const x = base.x + Math.round(Math.sin(rise * 0.6 + smokeAge * 3) * Math.min(2, rise / 4));
          if (!ditherOn(x, y, (1 - progress) * (1 - k / 10))) continue;
          frame.plot(x, y, k < 5 ? colors.smoke[0] : colors.smoke[1]);
        }
      }
    },
    toggle() {
      lit = !lit;
      if (lit) {
        flicker();
        smokeAge = undefined;
      } else {
        smokeAge = 0;
      }
    },
  };
}

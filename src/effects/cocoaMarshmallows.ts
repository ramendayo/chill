import { Random } from "../engine/random";
import type { Effect, PaletteIndex } from "../engine/types";

export interface MarshmallowItem {
  readonly x: number;
  readonly w: number;
  readonly h: number;
}

export interface CocoaMarshmallowsOptions {
  /** Top row of the cocoa liquid inside the mug; pixels below this are clipped. */
  readonly surfaceY: number;
  readonly items: readonly MarshmallowItem[];
  readonly colors: {
    /** Top highlight row peeking above the rim. */
    readonly top: PaletteIndex;
    /** Lower body row(s) sitting near the cocoa. */
    readonly shade: PaletteIndex;
  };
  /** Gentle idle bobbing period range per marshmallow. */
  readonly ambient: { readonly periodSeconds: { readonly min: number; readonly max: number } };
  /** Damped dip-and-rebound triggered when the mug is clicked. */
  readonly clickBounce: {
    readonly amplitude: number;
    readonly frequencyHz: number;
    readonly decaySeconds: number;
    readonly staggerSeconds: number;
  };
  readonly seed: number;
}

export interface CocoaMarshmallows extends Effect {
  /** Dips the marshmallows into the cocoa and lets them bounce back to rest. */
  bob(): void;
}

interface MarshmallowState {
  readonly item: MarshmallowItem;
  readonly periodSeconds: number;
  readonly phase: number;
}

/** Plump marshmallows peeking over a mug's rim, gently bobbing up and down in the cocoa. */
export function createCocoaMarshmallows(options: CocoaMarshmallowsOptions): CocoaMarshmallows {
  const { surfaceY, colors, ambient, clickBounce } = options;
  const random = new Random(options.seed);
  const marshmallows: MarshmallowState[] = options.items.map((item) => ({
    item,
    periodSeconds: random.float(ambient.periodSeconds.min, ambient.periodSeconds.max),
    phase: random.float(0, Math.PI * 2),
  }));
  const maxBounceAge =
    clickBounce.decaySeconds * 4 + clickBounce.staggerSeconds * Math.max(0, marshmallows.length - 1);
  let elapsedSeconds = 0;
  let bobAge: number | undefined;

  return {
    update(step) {
      elapsedSeconds += step;
      if (bobAge !== undefined) {
        bobAge += step;
        if (bobAge > maxBounceAge) bobAge = undefined;
      }
    },

    draw(frame) {
      marshmallows.forEach(({ item, periodSeconds, phase }, index) => {
        const angle = (elapsedSeconds / periodSeconds) * Math.PI * 2 + phase;
        // Spend most of the cycle floating at 0, dipping slowly to +1 into the cocoa.
        let dy = Math.sin(angle) > 0.55 ? 1 : 0;
        if (bobAge !== undefined) {
          const t = bobAge - index * clickBounce.staggerSeconds;
          if (t > 0) {
            const bounce =
              Math.sin(t * Math.PI * 2 * clickBounce.frequencyHz) *
              Math.exp(-t / clickBounce.decaySeconds) *
              clickBounce.amplitude;
            dy = Math.round(bounce);
          }
        }
        const y0 = surfaceY - item.h + dy;
        for (let row = 0; row < item.h; row++) {
          const y = y0 + row;
          if (y > surfaceY) continue;
          const color = row === 0 ? colors.top : colors.shade;
          for (let dx = 0; dx < item.w; dx++) {
            frame.plot(item.x + dx, y, color);
          }
        }
      });
    },

    bob() {
      bobAge = 0;
    },
  };
}

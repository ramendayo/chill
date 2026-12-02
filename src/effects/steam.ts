import { ditherOn } from "../engine/dither";
import type { Effect, PaletteIndex, Point } from "../engine/types";

export interface SteamPlume {
  /** Horizontal offset from the origin. */
  readonly dx: number;
  /** Shifts this plume's rise and sway so plumes do not move in lockstep. */
  readonly phaseOffset: number;
  readonly swayOffset: number;
}

export interface SteamOptions {
  /** Where the steam leaves the cup. */
  readonly origin: Point;
  readonly plumes: readonly SteamPlume[];
  /**
   * A puff rises through phases 0 → `cycleLength`, then starts over at the cup. Puffs are
   * `puffSpacing` phases apart; only the first `visiblePhases` phases are drawn.
   */
  readonly cycleLength: number;
  readonly puffSpacing: number;
  readonly visiblePhases: number;
  readonly phasesPerSecond: number;
  /** Pixels risen per phase. */
  readonly risePerPhase: number;
  readonly sway: {
    readonly amplitude: number;
    /** Radians per phase. */
    readonly frequency: number;
    readonly phasesPerSecond: number;
  };
  /** Colour by phase: the first entry whose `belowPhase` is above the puff's phase. */
  readonly colors: readonly { readonly belowPhase: number; readonly color: PaletteIndex }[];
  /** After a puff() the steam thins out to nothing over this many seconds. */
  readonly fadeSeconds: number;
}

export interface Steam extends Effect {
  /** Fresh, full steam (as if the drink was just poured); it then fades out again. */
  puff(): void;
}

/** Wisps rising from a hot drink, thinning out as it cools. */
export function createSteam(options: SteamOptions): Steam {
  const { origin, plumes, cycleLength, puffSpacing, risePerPhase, sway, colors, fadeSeconds } = options;
  let elapsedSeconds = 0;
  // Starts fresh, so the scene opens with steam already rising.
  let secondsSincePuff = 0;

  const colorFor = (phase: number): PaletteIndex | undefined =>
    colors.find((entry) => phase < entry.belowPhase)?.color;

  return {
    update(step) {
      elapsedSeconds += step;
      secondsSincePuff += step;
    },

    draw(frame) {
      const strength = Math.max(0, 1 - secondsSincePuff / fadeSeconds);
      if (strength === 0) return;
      // Cooling steam does not rise as far...
      const visiblePhases = options.visiblePhases * Math.min(1, 0.3 + strength);

      plumes.forEach((plume, plumeIndex) => {
        for (let i = 0; i < cycleLength; i++) {
          if ((i + plumeIndex) % puffSpacing !== 0) continue;
          const phase = (i + elapsedSeconds * options.phasesPerSecond + plume.phaseOffset) % cycleLength;
          if (phase >= visiblePhases) continue;
          const swayAngle = (phase + elapsedSeconds * sway.phasesPerSecond + plume.swayOffset) * sway.frequency;
          const x = origin.x + plume.dx + Math.trunc(Math.sin(swayAngle) * sway.amplitude);
          const y = origin.y - Math.trunc(phase * risePerPhase);
          // ...and gets patchier: a dithered share of the wisp pixels drops out.
          if (!ditherOn(x, y, strength)) continue;
          const color = colorFor(phase);
          if (color !== undefined) frame.plot(x, y, color);
        }
      });
    },

    puff() {
      secondsSincePuff = 0;
    },
  };
}

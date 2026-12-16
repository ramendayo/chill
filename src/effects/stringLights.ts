import { ditherOn } from "../engine/dither";
import { Random, wrap } from "../engine/random";
import type { Effect, PaletteIndex, Point } from "../engine/types";

export interface Bulb extends Point {
  /** Colour while lit. */
  readonly color: PaletteIndex;
}

/**
 * How the bulbs blink. A click on the lights moves on to the next one, like the button on
 * a real set of fairy lights.
 * - `twinkle`: all lit, each dimming for a moment at its own pace
 * - `chase`: lit in pairs that march along the string
 * - `breathe`: all of them slowly fading down and up together
 */
export type BlinkPattern = "twinkle" | "chase" | "breathe";

export interface StringLightsOptions {
  /** In string order: `chase` marches along it. */
  readonly bulbs: readonly Bulb[];
  /** What each lit colour turns into while the bulb is dark. */
  readonly dimColors: ReadonlyMap<PaletteIndex, PaletteIndex>;
  readonly patterns: readonly [BlinkPattern, ...BlinkPattern[]];
  /** Bulbs a `chase` step moves on per second. */
  readonly chaseStepsPerSecond: number;
  /** Seconds for one fade down and up in `breathe`. */
  readonly breatheSeconds: number;
  /** Slowest and quickest `twinkle`, in dips per second. Each bulb gets its own pace. */
  readonly twinklesPerSecond: { readonly min: number; readonly max: number };
  readonly seed: number;
}

export interface StringLights extends Effect {
  /** Switches to the next blink pattern, wrapping around to the first. */
  nextPattern(): void;
  /** The bulbs lit right now, for light they cast on the room. */
  litBulbs(): readonly Bulb[];
}

/** Fairy lights drawn on top of the picture: one pixel per bulb, lit or dimmed. */
export function createStringLights(options: StringLightsOptions): StringLights {
  const { dimColors, patterns, chaseStepsPerSecond, breatheSeconds } = options;
  const random = new Random(options.seed);
  const bulbs = options.bulbs.map((bulb) => {
    const dim = dimColors.get(bulb.color);
    if (dim === undefined) {
      throw new Error(`String light at (${bulb.x}, ${bulb.y}) has colour ${bulb.color}, which has no dim colour`);
    }
    return {
      ...bulb,
      dim,
      twinkleSpeed: random.float(options.twinklesPerSecond.min, options.twinklesPerSecond.max) * Math.PI * 2,
      twinklePhase: random.float(0, Math.PI * 2),
    };
  });
  let patternIndex = 0;
  // Restarted on every switch, so a new pattern always begins from the same point.
  let patternSeconds = 0;

  const isLit = (bulb: (typeof bulbs)[number], index: number): boolean => {
    switch (patterns[patternIndex]!) {
      case "twinkle":
        // Mostly steady: only the bottom fifth of the wave counts as a dip.
        return Math.sin(patternSeconds * bulb.twinkleSpeed + bulb.twinklePhase) > -0.8;
      case "chase": {
        // Two lit, two dark, shifting one bulb along per step.
        const step = Math.floor(patternSeconds * chaseStepsPerSecond);
        return wrap(step - index, 4) < 2;
      }
      case "breathe": {
        // Never fully dark, so the room keeps a little of their light.
        const brightness = 0.6 + 0.4 * Math.cos((patternSeconds / breatheSeconds) * Math.PI * 2);
        return ditherOn(bulb.x, bulb.y, brightness);
      }
    }
  };

  return {
    update(step) {
      patternSeconds += step;
    },
    draw(frame) {
      bulbs.forEach((bulb, index) => {
        frame.plot(bulb.x, bulb.y, isLit(bulb, index) ? bulb.color : bulb.dim);
      });
    },
    nextPattern() {
      patternIndex = (patternIndex + 1) % patterns.length;
      patternSeconds = 0;
    },
    litBulbs() {
      return bulbs.filter(isLit);
    },
  };
}

import { Random } from "../engine/random";
import type { Effect, PaletteIndex } from "../engine/types";
import { type Bulb, createStringLights } from "./stringLights";

export interface TownLightsOptions {
  /** One string per building, each in the order it lights up when relit. */
  readonly strings: readonly (readonly Bulb[])[];
  /** What a bulb shows while off: the building behind it. */
  readonly offColor: PaletteIndex;
  /** Slowest and quickest twinkle, in dips per second, as for `createStringLights`. */
  readonly twinklesPerSecond: { readonly min: number; readonly max: number };
  /**
   * Now and then one building's string goes dark for a moment and comes back on bulb by
   * bulb from one end, like illuminations being switched on across the town.
   */
  readonly relight: {
    /** Seconds between relights, picked between these. */
    readonly gapSeconds: { readonly min: number; readonly max: number };
    readonly darkSeconds: number;
    readonly bulbsPerSecond: number;
  };
  readonly seed: number;
}

/** Illuminations on the buildings outside: twinkling strings that now and then relight. */
export function createTownLights(options: TownLightsOptions): Effect {
  const { strings, offColor, relight } = options;
  const random = new Random(options.seed);
  // The twinkling itself is the room's fairy lights, slowed down; the relight is drawn over it.
  const twinkle = createStringLights({
    bulbs: strings.flat(),
    dimColors: new Map(strings.flat().map((bulb) => [bulb.color, offColor])),
    patterns: ["twinkle"],
    chaseStepsPerSecond: 0,
    breatheSeconds: 1,
    twinklesPerSecond: options.twinklesPerSecond,
    seed: options.seed,
  });

  let untilRelight = random.float(relight.gapSeconds.min, relight.gapSeconds.max);
  /** The string being relit, and seconds since it went dark. */
  let relighting: { readonly bulbs: readonly Bulb[]; seconds: number } | undefined;

  return {
    update(step) {
      twinkle.update(step);
      if (relighting) {
        relighting.seconds += step;
        const litCount = (relighting.seconds - relight.darkSeconds) * relight.bulbsPerSecond;
        if (litCount >= relighting.bulbs.length) relighting = undefined;
        return;
      }
      untilRelight -= step;
      if (untilRelight > 0) return;
      untilRelight = random.float(relight.gapSeconds.min, relight.gapSeconds.max);
      const string = strings[random.int(0, strings.length - 1)];
      if (!string) return;
      // Either end can be where the switch is.
      relighting = { bulbs: random.pick([string, [...string].reverse()]), seconds: 0 };
    },
    draw(frame) {
      twinkle.draw(frame);
      if (!relighting) return;
      const litCount = Math.max(0, Math.floor((relighting.seconds - relight.darkSeconds) * relight.bulbsPerSecond));
      for (const bulb of relighting.bulbs.slice(litCount)) frame.plot(bulb.x, bulb.y, offColor);
    },
  };
}

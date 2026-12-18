import type { SleighPosition } from "../effects/sleighFlight";
import { Random } from "../engine/random";
import type { Sound } from "../engine/types";
import { createRandomEvents, logUniform, type RandomEvents } from "./randomEvents";
import { playStruckTone, type SinePartial } from "./struckTone";

export interface SleighBellsOptions {
  readonly gain: number;
  /** Where the sleigh is, or undefined while none is flying: the bells ring only then. */
  readonly position: () => SleighPosition | undefined;
  /** Scene columns heard from full left to full right, `panDepth` at the ends. */
  readonly panSpan: { readonly x0: number; readonly x1: number };
  readonly panDepth: number;
  /** A string of little bells, each a slightly different pitch, picked between these. */
  readonly hz: { readonly low: number; readonly high: number };
  /** Inharmonic, like a small round bell's: what makes it ring "metal". */
  readonly partials: readonly [SinePartial, ...SinePartial[]];
  readonly ringSeconds: number;
  /** Shakes of the harness a second, at random moments: each jostles a few bells at once. */
  readonly shakesPerSecond: number;
  readonly bellsPerShake: { readonly min: number; readonly max: number };
  /** The bells of one shake ring within this long of each other: the "シャン" of a jingle. */
  readonly shakeSpreadSeconds: number;
  /** Heard from inside, through the window glass. */
  readonly muffleHz: number;
  /** Seconds for the level and the pan to follow the sleigh. */
  readonly followSeconds: number;
  readonly seed: number;
}

/**
 * The jingle of the sleigh's harness bells, as long as it is flying past: swelling as it
 * comes in, fading as it goes, and moving across from one side to the other with it.
 */
export function createSleighBells(options: SleighBellsOptions): Sound {
  const { hz, partials, bellsPerShake, panSpan } = options;
  const random = new Random(options.seed);
  let graph: { fade: GainNode; panner: StereoPannerNode; bus: GainNode } | undefined;

  const shakes: RandomEvents = createRandomEvents(1, options.shakesPerSecond, random, (context, output, at) => {
    const count = random.int(bellsPerShake.min, bellsPerShake.max);
    for (let bell = 0; bell < count; bell++) {
      playStruckTone(context, output, {
        hz: logUniform(random, hz.low, hz.high),
        // Mostly soft, so the odd louder one stands out like a bell that swung harder.
        level: random.float(0.3, 1) ** 2 / count,
        at: at + random.float(0, options.shakeSpreadSeconds),
        ringSeconds: options.ringSeconds * random.float(0.7, 1.2),
        partials,
      });
    }
  });

  return {
    connect(context, output) {
      const panner = context.createStereoPanner();
      const muffle = context.createBiquadFilter();
      muffle.type = "lowpass";
      muffle.frequency.value = options.muffleHz;
      const fade = context.createGain();
      fade.gain.value = 0;
      const bus = context.createGain();
      bus.gain.value = options.gain;
      panner.connect(muffle).connect(fade).connect(bus).connect(output);
      shakes.connect(context, panner);
      graph = { fade, panner, bus };
    },

    update(stepSeconds, audioTime) {
      if (!graph) return;
      const position = options.position();
      // Quiet between flights; the fade, not the rate, shapes the coming and going.
      shakes.setRateScale(position ? 1 : 0);
      // In and out like a sine across the crossing: already faintly heard before the
      // team shows at the window's edge, and still after it has gone.
      const level = position ? Math.sin(Math.PI * Math.min(1, Math.max(0, position.progress))) : 0;
      graph.fade.gain.setTargetAtTime(level, audioTime, options.followSeconds);
      if (position) {
        const across = (position.x - panSpan.x0) / (panSpan.x1 - panSpan.x0);
        const pan = (Math.min(1, Math.max(0, across)) * 2 - 1) * options.panDepth;
        graph.panner.pan.setTargetAtTime(pan, audioTime, options.followSeconds);
      }
      shakes.update(stepSeconds, audioTime);
    },

    dispose() {
      shakes.dispose();
      graph?.bus.disconnect();
      graph = undefined;
    },
  };
}

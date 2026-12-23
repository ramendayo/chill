import { Random } from "../engine/random";
import type { Sound } from "../engine/types";
import { brownNoise, createLoopingNoise, grainNoise, pinkNoise, type NoiseGenerator } from "./noise";

/** A layer whose `gain` is 0 is left out altogether. */
export interface NoiseBedOptions {
  /** Brown noise below `cutoffHz`: the low "rumble" (rain on everything outside, a fire's roar). */
  readonly low: { readonly gain: number; readonly cutoffHz: number };
  /** Pink noise around `centerHz`: the body of the sound (the rain's "shhh"). `width` is 1/Q of the band. */
  readonly mid: { readonly gain: number; readonly centerHz: number; readonly width: number };
  /** Pink noise above `cutoffHz`: a faint fizz on top (fine drops). */
  readonly high: { readonly gain: number; readonly cutoffHz: number };
  /**
   * Tiny impacts scattered at random, band-passed around `centerHz`: the grain (the rain's
   * "パラパラ") that keeps the bed from sounding like smooth static. `decayMs` is a grain's
   * typical length.
   */
  readonly grains: {
    readonly gain: number;
    readonly ratePerSecond: number;
    readonly decayMs: number;
    readonly centerHz: number;
    readonly width: number;
  };
  /** Everything above this is softened (as if heard through window glass). */
  readonly muffleHz: number;
  /** The whole bed gets louder and softer: each change goes up to ±`depth` and takes about `intervalSeconds`. */
  readonly swell: { readonly depth: number; readonly intervalSeconds: number };
  readonly seed: number;
}

/**
 * Loop lengths of the four layers in seconds. They share no common period for a long
 * time, so the layers never line up and the loops are not heard repeating.
 */
const LOOP_SECONDS = { low: 7, mid: 9, high: 5, grains: 11 } as const;

/**
 * A steady bed of sound: up to four filtered noise layers that swell together, softened above
 * `muffleHz`. Tuned one way it is rain heard through a window, another way the roar of a fire.
 */
export function createNoiseBed(options: NoiseBedOptions): Sound {
  const { low, mid, high, grains, muffleHz, swell } = options;
  const random = new Random(options.seed);
  let swellGain: GainNode | undefined;
  const loops: AudioBufferSourceNode[] = [];
  /** Audio time at which the next swell change starts. */
  let nextSwellAt = 0;

  return {
    connect(context, output) {
      const swellNode = context.createGain();
      swellGain = swellNode;
      const muffle = context.createBiquadFilter();
      muffle.type = "lowpass";
      muffle.frequency.value = muffleHz;
      swellNode.connect(muffle).connect(output);

      const layer = (
        seconds: number,
        noise: NoiseGenerator,
        filterType: BiquadFilterType,
        frequency: number,
        gain: number,
        q?: number,
      ): void => {
        // Its looping buffer would take megabytes and be filtered all the time, unheard.
        if (gain <= 0) return;
        const source = context.createBufferSource();
        source.buffer = createLoopingNoise(context, seconds, noise, random);
        source.loop = true;
        const filter = context.createBiquadFilter();
        filter.type = filterType;
        filter.frequency.value = frequency;
        if (q !== undefined) filter.Q.value = q;
        const level = context.createGain();
        level.gain.value = gain;
        source.connect(filter).connect(level).connect(swellNode);
        source.start(context.currentTime);
        loops.push(source);
      };
      layer(LOOP_SECONDS.low, brownNoise, "lowpass", low.cutoffHz, low.gain);
      layer(LOOP_SECONDS.mid, pinkNoise, "bandpass", mid.centerHz, mid.gain, 1 / mid.width);
      layer(LOOP_SECONDS.high, pinkNoise, "highpass", high.cutoffHz, high.gain);
      layer(
        LOOP_SECONDS.grains,
        grainNoise(grains.ratePerSecond, grains.decayMs, context.sampleRate),
        "bandpass",
        grains.centerHz,
        grains.gain,
        1 / grains.width,
      );
      nextSwellAt = context.currentTime;
    },

    update(_stepSeconds, audioTime) {
      if (!swellGain) return;
      // After the context was suspended, carry on from now rather than replaying the gap.
      nextSwellAt = Math.max(nextSwellAt, audioTime);
      // Schedule slightly ahead so the change starts on time even if a step is late.
      while (nextSwellAt < audioTime + 0.2) {
        const target = 1 + swell.depth * (random.next() * 2 - 1);
        // setTargetAtTime approaches the target exponentially; a third of the interval as
        // the time constant gets most of the way there before the next change begins.
        swellGain.gain.setTargetAtTime(target, nextSwellAt, swell.intervalSeconds / 3);
        nextSwellAt += swell.intervalSeconds * random.float(0.6, 1.4);
      }
    },

    dispose() {
      for (const source of loops) source.stop();
      loops.length = 0;
      swellGain?.disconnect();
      swellGain = undefined;
    },
  };
}

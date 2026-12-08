import { Random } from "../engine/random";
import type { Sound } from "../engine/types";
import { whiteNoise } from "./noise";
import { createRandomEvents, logUniform, panner, randomLevel } from "./randomEvents";

/** Length of the shared noise every snap is cut from; each snap starts at a random offset. */
const SNAP_NOISE_SECONDS = 0.3;

export interface FireCrackleOptions {
  readonly gain: number;
  /** Average crackles per second; each crackle is a little cluster of snaps. */
  readonly ratePerSecond: number;
  /** Snaps in one crackle, picked between these, and the time they are spread over. */
  readonly snaps: { readonly min: number; readonly max: number; readonly withinMs: number };
  /** Pitch range and typical tail of an ordinary snap ("パチ"). */
  readonly lowHz: number;
  readonly highHz: number;
  readonly decayMs: number;
  /**
   * Share of crackles that are one bigger, lower pop instead ("パンッ"): sap or a pocket of
   * air bursting in the wood. `pitch` and `decay` are relative to an ordinary snap.
   */
  readonly pop: { readonly chance: number; readonly pitch: number; readonly decay: number; readonly level: number };
  /** 0 = all in the centre, 1 = anywhere from hard left to hard right. A fire is one spot, so keep it small. */
  readonly spread: number;
  readonly seed: number;
}

/**
 * Wood crackling in a fire: clusters of very short noise snaps at random moments, now and
 * then a single louder pop. Real crackle comes in little bursts rather than single clicks,
 * which is what keeps it from sounding like rain ticking on glass.
 */
export function createFireCrackle(options: FireCrackleOptions): Sound {
  const { snaps, pop, spread } = options;
  const random = new Random(options.seed);
  let noise: AudioBuffer | undefined;

  const snap = (context: BaseAudioContext, output: AudioNode, at: number, hz: number, decaySeconds: number, level: number): void => {
    if (!noise) {
      noise = context.createBuffer(1, Math.round(SNAP_NOISE_SECONDS * context.sampleRate), context.sampleRate);
      noise.getChannelData(0).set(whiteNoise(noise.length, random));
    }
    const source = context.createBufferSource();
    source.buffer = noise;
    const band = context.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = hz;
    band.Q.value = random.float(1.5, 4);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(level, at + 0.0005);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.0005 + decaySeconds);
    source.connect(band).connect(envelope).connect(output);
    source.start(at, random.float(0, SNAP_NOISE_SECONDS * 0.8), 0.001 + decaySeconds + 0.01);
  };

  return createRandomEvents(options.gain, options.ratePerSecond, random, (context, output, at) => {
    // One crackle comes from one spot in the fire, so its snaps share a position.
    const position = panner(context, random, spread);
    position.connect(output);
    const decay = options.decayMs / 1000;

    if (random.next() < pop.chance) {
      const hz = logUniform(random, options.lowHz, options.highHz) * pop.pitch;
      snap(context, position, at, hz, decay * pop.decay * random.float(0.8, 1.2), pop.level * randomLevel(random, 0.6));
      return;
    }
    const count = random.int(snaps.min, snaps.max);
    for (let i = 0; i < count; i++) {
      // Crowded towards the start, like a split in the wood running and then stopping.
      const offset = (snaps.withinMs / 1000) * random.next() ** 1.6;
      const hz = logUniform(random, options.lowHz, options.highHz);
      snap(context, position, at + offset, hz, decay * random.float(0.5, 1.5), randomLevel(random, 0.2));
    }
  });
}

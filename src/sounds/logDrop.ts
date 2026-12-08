import { Random } from "../engine/random";
import type { Sound } from "../engine/types";
import { brownNoise } from "./noise";

/** Length of the rumbling noise under the knock. */
const THUMP_NOISE_SECONDS = 0.4;

export interface LogDropOptions {
  readonly gain: number;
  /** The wood knocking on the other logs ("ゴトッ"): a sine falling in pitch as it dies away. */
  readonly knock: { readonly hz: number; readonly drop: number; readonly decayMs: number };
  /** The dull thud of the impact under it: low noise, as long as `decayMs`. */
  readonly thud: { readonly gain: number; readonly decayMs: number };
  /** How much pitch and length change from one drop to the next: 0.15 = ±15%. */
  readonly variation: number;
  readonly seed: number;
}

/**
 * A log dropped onto the fire. Like the lamp switch, it schedules nothing on its own and is
 * triggered with `play`; the crackle that follows comes from the fire's own crackle sound.
 */
export function createLogDrop(options: LogDropOptions): Sound & { play(): void } {
  const { knock, thud, variation } = options;
  const random = new Random(options.seed);
  let graph: { context: BaseAudioContext; output: GainNode; noise: AudioBuffer } | undefined;

  const vary = (value: number): number => value * (1 + random.float(-variation, variation));

  return {
    connect(context, destination) {
      const output = context.createGain();
      output.gain.value = options.gain;
      output.connect(destination);
      const noise = context.createBuffer(1, Math.round(THUMP_NOISE_SECONDS * context.sampleRate), context.sampleRate);
      noise.getChannelData(0).set(brownNoise(noise.length, random));
      graph = { context, output, noise };
    },

    update() {},

    dispose() {
      graph?.output.disconnect();
      graph = undefined;
    },

    play() {
      // Nothing while sound is off: a suspended context would hold the knock and play it
      // late, the moment sound is switched back on.
      if (!graph || graph.context.state !== "running") return;
      const { context, output, noise } = graph;
      const at = context.currentTime + 0.01;

      const hz = vary(knock.hz);
      const knockSeconds = vary(knock.decayMs / 1000);
      const tone = context.createOscillator();
      tone.frequency.setValueAtTime(hz, at);
      // +1 Hz keeps the target above 0, which an exponential ramp cannot reach.
      tone.frequency.exponentialRampToValueAtTime(hz * (1 - knock.drop) + 1, at + knockSeconds);
      const toneEnvelope = context.createGain();
      toneEnvelope.gain.setValueAtTime(0, at);
      toneEnvelope.gain.linearRampToValueAtTime(1, at + 0.003);
      toneEnvelope.gain.exponentialRampToValueAtTime(0.0001, at + knockSeconds);
      tone.connect(toneEnvelope).connect(output);
      tone.start(at);
      tone.stop(at + knockSeconds + 0.02);

      const thudSeconds = vary(thud.decayMs / 1000);
      const rumble = context.createBufferSource();
      rumble.buffer = noise;
      const low = context.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.value = 400;
      const thudEnvelope = context.createGain();
      thudEnvelope.gain.setValueAtTime(0, at);
      thudEnvelope.gain.linearRampToValueAtTime(thud.gain, at + 0.002);
      thudEnvelope.gain.exponentialRampToValueAtTime(0.0001, at + thudSeconds);
      rumble.connect(low).connect(thudEnvelope).connect(output);
      rumble.start(at, 0, thudSeconds + 0.02);
    },
  };
}

import type { Random } from "../engine/random";

/** Fills `length` samples of noise. */
export type NoiseGenerator = (length: number, random: Random) => Float32Array;

/** White noise: every frequency equally loud. Harsh on its own; used for short bursts. */
export const whiteNoise: NoiseGenerator = (length, random) => {
  const out = new Float32Array(length);
  for (let i = 0; i < length; i++) out[i] = random.next() * 2 - 1;
  return out;
};

/**
 * Pink noise (about -3 dB per octave): the even "shhh" of steady rain or a waterfall.
 * Paul Kellet's refined filter, a standard cheap approximation.
 */
export const pinkNoise: NoiseGenerator = (length, random) => {
  const out = new Float32Array(length);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < length; i++) {
    const white = random.next() * 2 - 1;
    b0 = 0.99886 * b0 + white * 0.0555179;
    b1 = 0.99332 * b1 + white * 0.0750759;
    b2 = 0.969 * b2 + white * 0.153852;
    b3 = 0.8665 * b3 + white * 0.3104856;
    b4 = 0.55 * b4 + white * 0.5329522;
    b5 = -0.7616 * b5 - white * 0.016898;
    out[i] = b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362;
    b6 = white * 0.115926;
  }
  return out;
};

/** Brown noise (about -6 dB per octave): the low rumble of rain heard from indoors. */
export const brownNoise: NoiseGenerator = (length, random) => {
  const out = new Float32Array(length);
  let last = 0;
  for (let i = 0; i < length; i++) {
    // Leaky integration of white noise; the leak keeps it from drifting off centre.
    last = (last + 0.02 * (random.next() * 2 - 1)) / 1.02;
    out[i] = last;
  }
  return out;
};

/** Length of the cross-fade that hides the loop point. */
const LOOP_FADE_SECONDS = 0.5;
/** Every noise buffer is scaled to this peak, so layer gains alone set the balance. */
const NOISE_PEAK = 0.5;

/**
 * A stereo noise buffer that can loop without a click.
 *
 * Generates `LOOP_FADE_SECONDS` more than needed and cross-fades that tail into the start,
 * so the sample after the last one continues smoothly. The fade is equal-power (square
 * root weights) because the two halves are unrelated noise, which keeps the level steady.
 * Left and right are generated separately so the rain sounds wide rather than centred.
 */
export function createLoopingNoise(
  context: BaseAudioContext,
  seconds: number,
  generate: NoiseGenerator,
  random: Random,
): AudioBuffer {
  const rate = context.sampleRate;
  const length = Math.round(seconds * rate);
  const fade = Math.round(LOOP_FADE_SECONDS * rate);
  const buffer = context.createBuffer(2, length, rate);
  for (let channel = 0; channel < buffer.numberOfChannels; channel++) {
    const raw = generate(length + fade, random);
    const out = buffer.getChannelData(channel);
    out.set(raw.subarray(0, length));
    for (let i = 0; i < fade; i++) {
      const t = i / fade;
      out[i] = raw[i]! * Math.sqrt(t) + raw[length + i]! * Math.sqrt(1 - t);
    }
    normalizePeak(out, NOISE_PEAK);
  }
  return buffer;
}

function normalizePeak(samples: Float32Array, peak: number): void {
  let max = 0;
  for (const sample of samples) max = Math.max(max, Math.abs(sample));
  if (max === 0) return;
  const scale = peak / max;
  for (let i = 0; i < samples.length; i++) samples[i] = samples[i]! * scale;
}

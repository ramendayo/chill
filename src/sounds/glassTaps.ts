import { Random } from "../engine/random";
import type { Sound } from "../engine/types";
import { whiteNoise } from "./noise";

/** How far ahead of the audio clock events are scheduled; covers a late or skipped step. */
const LOOKAHEAD_SECONDS = 0.2;
/** Length of the shared noise the ticks are cut from; each tick starts at a random offset. */
const TICK_NOISE_SECONDS = 0.2;

export interface GlassTicksOptions {
  readonly gain: number;
  /** Average ticks per second; actual gaps are random (Poisson), like real rain. */
  readonly ratePerSecond: number;
  /** Each tick's pitch is picked between these. */
  readonly lowHz: number;
  readonly highHz: number;
  /** Typical length of the tick's tail. */
  readonly decayMs: number;
  /** 0 = all in the centre, 1 = anywhere from hard left to hard right. */
  readonly spread: number;
  readonly seed: number;
}

export interface WaterDropsOptions {
  readonly gain: number;
  readonly ratePerSecond: number;
  /** Starting pitch range of the drop's tone. */
  readonly lowHz: number;
  readonly highHz: number;
  /** How far the pitch glides up while the drop rings: 0.7 ends 70% higher than it began. */
  readonly chirp: number;
  readonly decayMs: number;
  readonly spread: number;
  readonly seed: number;
}

/**
 * Fine drops ticking on the glass ("チッ"): very short bursts of band-passed noise.
 * They are right on the window, so they bypass the glass muffling of the rain bed.
 */
export function createGlassTicks(options: GlassTicksOptions): Sound {
  const random = new Random(options.seed);
  let noise: AudioBuffer | undefined;

  return createRandomEvents(options.gain, options.ratePerSecond, random, (context, output, at) => {
    if (!noise) {
      noise = context.createBuffer(1, Math.round(TICK_NOISE_SECONDS * context.sampleRate), context.sampleRate);
      noise.getChannelData(0).set(whiteNoise(noise.length, random));
    }
    const source = context.createBufferSource();
    source.buffer = noise;
    const band = context.createBiquadFilter();
    band.type = "bandpass";
    band.frequency.value = logUniform(random, options.lowHz, options.highHz);
    band.Q.value = random.float(3, 7);
    const decay = (options.decayMs / 1000) * random.float(0.6, 1.4);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(randomLevel(random, 0.3), at + 0.001);
    envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.001 + decay);
    source.connect(band).connect(envelope).connect(panner(context, random, options.spread)).connect(output);
    source.start(at, random.float(0, TICK_NOISE_SECONDS * 0.75), 0.002 + decay + 0.01);
  });
}

/**
 * Bigger drops hitting the glass ("ポツ"): a short sine whose pitch glides upwards, the
 * sound of a drop trapping a tiny air bubble, with a 1 ms click for the impact.
 */
export function createWaterDrops(options: WaterDropsOptions): Sound {
  const random = new Random(options.seed);
  let clickNoise: AudioBuffer | undefined;

  return createRandomEvents(options.gain, options.ratePerSecond, random, (context, output, at) => {
    if (!clickNoise) {
      clickNoise = context.createBuffer(1, Math.round(0.01 * context.sampleRate), context.sampleRate);
      clickNoise.getChannelData(0).set(whiteNoise(clickNoise.length, random));
    }
    const startHz = logUniform(random, options.lowHz, options.highHz);
    const decay = (options.decayMs / 1000) * random.float(0.6, 1.4);
    const level = randomLevel(random, 0.35);
    const pan = panner(context, random, options.spread);
    pan.connect(output);

    const tone = context.createOscillator();
    tone.type = "sine";
    tone.frequency.setValueAtTime(startHz, at);
    tone.frequency.exponentialRampToValueAtTime(startHz * (1 + options.chirp), at + decay);
    const toneEnvelope = context.createGain();
    toneEnvelope.gain.setValueAtTime(0, at);
    toneEnvelope.gain.linearRampToValueAtTime(level, at + 0.002);
    toneEnvelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.002 + decay);
    tone.connect(toneEnvelope).connect(pan);
    tone.start(at);
    tone.stop(at + 0.01 + decay);

    const click = context.createBufferSource();
    click.buffer = clickNoise;
    const brighten = context.createBiquadFilter();
    brighten.type = "highpass";
    brighten.frequency.value = 3000;
    const clickEnvelope = context.createGain();
    clickEnvelope.gain.setValueAtTime(level * 0.4, at);
    clickEnvelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.004);
    click.connect(brighten).connect(clickEnvelope).connect(pan);
    click.start(at, 0, 0.006);
  });
}

type PlayEvent = (context: BaseAudioContext, output: AudioNode, at: number) => void;

/**
 * A Sound made of short events at random moments (a Poisson process: on average
 * `ratePerSecond`, with gaps drawn from an exponential distribution, so they bunch up and
 * thin out naturally instead of ticking like a clock).
 */
function createRandomEvents(gain: number, ratePerSecond: number, random: Random, play: PlayEvent): Sound {
  let bus: { context: BaseAudioContext; node: GainNode } | undefined;
  let nextEventAt = 0;

  return {
    connect(context, output) {
      const node = context.createGain();
      node.gain.value = gain;
      node.connect(output);
      bus = { context, node };
      nextEventAt = context.currentTime;
    },
    update(_stepSeconds, audioTime) {
      if (!bus || ratePerSecond <= 0) return;
      // After the context was suspended, start again from now instead of catching up.
      nextEventAt = Math.max(nextEventAt, audioTime);
      while (nextEventAt < audioTime + LOOKAHEAD_SECONDS) {
        play(bus.context, bus.node, nextEventAt);
        nextEventAt += -Math.log(1 - random.next()) / ratePerSecond;
      }
    },
    dispose() {
      // Events already scheduled end on their own within a few hundred ms.
      bus?.node.disconnect();
      bus = undefined;
    },
  };
}

/**
 * Between `floor` and 1: mostly quiet, now and then a louder one (squaring skews the
 * spread towards quiet). Floors are the values tuned in the prototype.
 */
function randomLevel(random: Random, floor: number): number {
  return floor + (1 - floor) * random.next() ** 2;
}

/** Pitch spread evenly on a musical (logarithmic) scale rather than in raw Hz. */
function logUniform(random: Random, low: number, high: number): number {
  const [min, max] = low <= high ? [low, high] : [high, low];
  return min * Math.pow(max / min, random.next());
}

function panner(context: BaseAudioContext, random: Random, spread: number): StereoPannerNode {
  const node = context.createStereoPanner();
  node.pan.value = random.float(-spread, spread);
  return node;
}

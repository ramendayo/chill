import type { Random } from "../engine/random";
import type { Sound } from "../engine/types";

/** How far ahead of the audio clock events are scheduled; covers a late or skipped step. */
export const LOOKAHEAD_SECONDS = 0.2;

/** Builds one event's nodes into `output`, starting at audio time `at`. */
export type PlayEvent = (context: BaseAudioContext, output: AudioNode, at: number) => void;

export interface RandomEvents extends Sound {
  /**
   * Multiplies the average rate from the next event on (1 = as created). A gap already
   * drawn still runs out first, which at these rates is a fraction of a second.
   */
  setRateScale(scale: number): void;
  /**
   * Plays one event right away (`delaySeconds` from now), on top of the random ones, e.g. in
   * answer to a click. Does nothing while sound is off: a suspended context would hold the
   * event and play it late, the moment sound is switched back on.
   */
  playSoon(delaySeconds: number): void;
}

/**
 * A Sound made of short events at random moments (a Poisson process: on average
 * `ratePerSecond`, with gaps drawn from an exponential distribution, so they bunch up and
 * thin out naturally instead of ticking like a clock).
 */
export function createRandomEvents(gain: number, ratePerSecond: number, random: Random, play: PlayEvent): RandomEvents {
  let bus: { context: BaseAudioContext; node: GainNode } | undefined;
  let nextEventAt = 0;
  let rateScale = 1;

  return {
    connect(context, output) {
      const node = context.createGain();
      node.gain.value = gain;
      node.connect(output);
      bus = { context, node };
      nextEventAt = context.currentTime;
    },
    update(_stepSeconds, audioTime) {
      const rate = ratePerSecond * rateScale;
      if (!bus || rate <= 0) return;
      // After the context was suspended, start again from now instead of catching up.
      nextEventAt = Math.max(nextEventAt, audioTime);
      while (nextEventAt < audioTime + LOOKAHEAD_SECONDS) {
        play(bus.context, bus.node, nextEventAt);
        nextEventAt += -Math.log(1 - random.next()) / rate;
      }
    },
    dispose() {
      // Events already scheduled end on their own within a few hundred ms.
      bus?.node.disconnect();
      bus = undefined;
    },
    setRateScale(scale) {
      rateScale = scale;
    },
    playSoon(delaySeconds) {
      if (!bus || bus.context.state !== "running") return;
      // A short margin so the event is not scheduled in the past by the time it is built.
      play(bus.context, bus.node, bus.context.currentTime + 0.01 + delaySeconds);
    },
  };
}

/**
 * Between `floor` and 1: mostly quiet, now and then a louder one (squaring skews the
 * spread towards quiet). Each sound passes the floor tuned for it.
 */
export function randomLevel(random: Random, floor: number): number {
  return floor + (1 - floor) * random.next() ** 2;
}

/** Pitch spread evenly on a musical (logarithmic) scale rather than in raw Hz. */
export function logUniform(random: Random, low: number, high: number): number {
  const [min, max] = low <= high ? [low, high] : [high, low];
  return min * Math.pow(max / min, random.next());
}

export function panner(context: BaseAudioContext, random: Random, spread: number): StereoPannerNode {
  const node = context.createStereoPanner();
  node.pan.value = random.float(-spread, spread);
  return node;
}

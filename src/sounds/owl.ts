import { Random } from "../engine/random";
import type { Sound } from "../engine/types";
import { LOOKAHEAD_SECONDS } from "./randomEvents";

/** One "ホー" within a call, timed from the start of the call. */
export interface OwlHoot {
  readonly offsetSeconds: number;
  readonly durationSeconds: number;
  /** Multiplies the owl's base pitch, so one call can have higher and lower hoots. */
  readonly pitch: number;
  /** 0..1, relative to the loudest hoot. */
  readonly level: number;
}

export interface OwlOptions {
  readonly gain: number;
  /** Base pitch of a hoot; owls hoot low, a few hundred Hz. */
  readonly hz: number;
  /** Calls the owl picks from, each a run of hoots ("ホー、ホーホー"). */
  readonly calls: readonly [readonly OwlHoot[], ...(readonly OwlHoot[])[]];
  /** Silence before the first call, so it does not hoot the moment sound comes on. */
  readonly firstCall: { readonly minSeconds: number; readonly maxSeconds: number };
  /** Silence from the end of one call to the start of the next. */
  readonly gap: { readonly minSeconds: number; readonly maxSeconds: number };
  /** -1 (left) .. 1 (right): where in the woods it sits. Each call strays a little from it. */
  readonly pan: number;
  /** Everything above this is lost in the trees between the owl and the fire. */
  readonly muffleHz: number;
  /** How much each call's pitch and loudness vary: 0.05 = ±5%. */
  readonly variation: number;
  readonly seed: number;
}

/**
 * An owl somewhere off in the dark woods, calling every so often. Unlike crackle, the calls
 * are long and rare, so a call is never allowed to start before the last one has ended, and
 * there is a quiet spell before the first one.
 */
export function createOwl(options: OwlOptions): Sound {
  const { hz, calls, firstCall, gap, variation } = options;
  const random = new Random(options.seed);
  let graph: { context: BaseAudioContext; bus: GainNode; panner: StereoPannerNode } | undefined;
  let nextCallAt = 0;

  const hoot = (context: BaseAudioContext, output: AudioNode, note: OwlHoot, callHz: number, level: number, at: number): void => {
    const length = note.durationSeconds;
    const peakHz = callHz * note.pitch;
    const end = at + length;
    const envelope = context.createGain();
    // A soft onset and a long tail: a breathy "ホー", not a beep.
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(level * note.level, at + length * 0.2);
    envelope.gain.setValueAtTime(level * note.level, at + length * 0.45);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    envelope.connect(output);

    // The fundamental, with a faint second harmonic for a rounder, hollow tone.
    for (const [harmonic, weight] of [[1, 1], [2, 0.12]] as const) {
      const tone = context.createOscillator();
      tone.type = "sine";
      // Each hoot swells up to its pitch and sags at the end, as a real one does.
      tone.frequency.setValueAtTime(peakHz * harmonic * 0.94, at);
      tone.frequency.linearRampToValueAtTime(peakHz * harmonic, at + length * 0.3);
      tone.frequency.exponentialRampToValueAtTime(peakHz * harmonic * 0.9, end);
      const mix = context.createGain();
      mix.gain.value = weight;
      tone.connect(mix).connect(envelope);
      tone.start(at);
      tone.stop(end + 0.01);
    }
  };

  /** Schedules a whole call starting at `at` and returns how long it lasts. */
  const call = (context: BaseAudioContext, panner: StereoPannerNode, at: number): number => {
    const notes = random.pick(calls);
    const callHz = hz * random.float(1 - variation, 1 + variation);
    const level = random.float(1 - variation * 2, 1);
    panner.pan.setValueAtTime(options.pan + random.float(-0.1, 0.1), at);
    for (const note of notes) hoot(context, panner, note, callHz, level, at + note.offsetSeconds);
    return Math.max(...notes.map((note) => note.offsetSeconds + note.durationSeconds));
  };

  return {
    connect(context, output) {
      const bus = context.createGain();
      bus.gain.value = options.gain;
      const muffle = context.createBiquadFilter();
      muffle.type = "lowpass";
      muffle.frequency.value = options.muffleHz;
      const panner = context.createStereoPanner();
      panner.connect(muffle).connect(bus).connect(output);
      graph = { context, bus, panner };
      nextCallAt = context.currentTime + random.float(firstCall.minSeconds, firstCall.maxSeconds);
    },

    update(_stepSeconds, audioTime) {
      if (!graph) return;
      // After the context was suspended, carry on from now instead of catching up.
      nextCallAt = Math.max(nextCallAt, audioTime);
      if (nextCallAt >= audioTime + LOOKAHEAD_SECONDS) return;
      const length = call(graph.context, graph.panner, nextCallAt);
      nextCallAt += length + random.float(gap.minSeconds, gap.maxSeconds);
    },

    dispose() {
      // A call already scheduled may still have a few seconds to run, but the scene's
      // sounds have faded out by now, so cutting it off is not heard.
      graph?.bus.disconnect();
      graph = undefined;
    },
  };
}

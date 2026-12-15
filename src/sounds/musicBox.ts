import { Random } from "../engine/random";
import type { Sound } from "../engine/types";
import { LOOKAHEAD_SECONDS } from "./randomEvents";
import { playStruckTone, type SinePartial } from "./struckTone";

/** One plucked tine, timed in beats from the start of the tune. */
export interface MusicBoxNote {
  /** MIDI note number (60 = middle C). */
  readonly midi: number;
  readonly startBeat: number;
  /** 0..1, relative to the loudest note (the melody over the accompaniment). */
  readonly level: number;
}

export interface MusicBoxOptions {
  readonly gain: number;
  readonly tune: readonly MusicBoxNote[];
  /** Length of the tune in beats; the silence after the last note counts towards it. */
  readonly tuneBeats: number;
  readonly beatSeconds: number;
  readonly partials: readonly [SinePartial, ...SinePartial[]];
  /**
   * How long A5 (880 Hz) rings before dying away. Shorter, lighter tines ring for less
   * time, so higher notes are shortened by the square root of their pitch ratio.
   */
  readonly ringSecondsAtA5: number;
  /** Silence before the box first plays, so it does not start the moment sound comes on. */
  readonly firstPlay: { readonly minSeconds: number; readonly maxSeconds: number };
  /** Silence between one play-through and the next. */
  readonly gap: { readonly minSeconds: number; readonly maxSeconds: number };
  /** Each play-through runs this much slower or faster at random (0.04 = ±4%), as a spring-wound box does. */
  readonly tempoVariation: number;
  /** -1 (left) .. 1 (right): where in the room the box stands. */
  readonly pan: number;
  /** Softens the brightest overtones, as from across the room. */
  readonly muffleHz: number;
  readonly seed: number;
}

/**
 * A wind-up music box somewhere in the room, playing a tune now and then. Each note is a
 * few sines with a sharp pluck and a long fade, like a steel tine.
 */
export function createMusicBox(options: MusicBoxOptions): Sound {
  const { tune, partials, gap, ringSecondsAtA5 } = options;
  const random = new Random(options.seed);
  // In start order, so scheduling can walk them with one index.
  const notes = [...tune].sort((a, b) => a.startBeat - b.startBeat);
  let graph: { context: BaseAudioContext; bus: GainNode } | undefined;
  /** When the current play-through starts (or started), in audio time. */
  let playStartAt = 0;
  let beatSeconds = options.beatSeconds;
  let nextNoteIndex = 0;

  const pluck = (context: BaseAudioContext, output: AudioNode, note: MusicBoxNote, at: number): void => {
    const hz = 440 * 2 ** ((note.midi - 69) / 12);
    const ringSeconds = ringSecondsAtA5 * Math.sqrt(880 / hz);
    playStruckTone(context, output, { hz, level: note.level, at, ringSeconds, partials });
  };

  const startNextPlayThrough = (after: number): void => {
    playStartAt = after + random.float(gap.minSeconds, gap.maxSeconds);
    beatSeconds = options.beatSeconds * random.float(1 - options.tempoVariation, 1 + options.tempoVariation);
    nextNoteIndex = 0;
  };

  return {
    connect(context, output) {
      const bus = context.createGain();
      bus.gain.value = options.gain;
      const muffle = context.createBiquadFilter();
      muffle.type = "lowpass";
      muffle.frequency.value = options.muffleHz;
      const panner = context.createStereoPanner();
      panner.pan.value = options.pan;
      bus.connect(muffle).connect(panner).connect(output);
      graph = { context, bus };
      playStartAt = context.currentTime + random.float(options.firstPlay.minSeconds, options.firstPlay.maxSeconds);
    },

    update(_stepSeconds, audioTime) {
      if (!graph) return;
      while (nextNoteIndex < notes.length) {
        const note = notes[nextNoteIndex]!;
        const at = playStartAt + note.startBeat * beatSeconds;
        if (at >= audioTime + LOOKAHEAD_SECONDS) return;
        // Notes whose time passed while the context was suspended are skipped, not played
        // all at once: the tune carries on from where it has got to.
        if (at >= audioTime) pluck(graph.context, graph.bus, note, at);
        nextNoteIndex++;
      }
      startNextPlayThrough(Math.max(audioTime, playStartAt + options.tuneBeats * beatSeconds));
    },

    dispose() {
      // Notes already scheduled ring on for a moment, but the scene's sounds have faded
      // out by now, so cutting them off is not heard.
      graph?.bus.disconnect();
      graph = undefined;
    },
  };
}

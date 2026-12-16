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

/** One play-through of the tune. */
export interface MusicBoxPlayback {
  /** Different for every play-through, so the sound can tell a new one from the last. */
  readonly id: number;
  /** Seconds since the first note; negative while the box is still opening before it. */
  readonly tuneSeconds: number;
  readonly beatSeconds: number;
}

export interface MusicBoxPlayerOptions {
  /** Length of the tune in beats; the silence after the last note counts towards it. */
  readonly tuneBeats: number;
  readonly beatSeconds: number;
  /** Each play-through runs this much slower or faster at random (0.04 = ±4%), as a spring-wound box does. */
  readonly tempoVariation: number;
  /** Seconds from the start of a play-through to its first note, while the box opens. */
  readonly leadInSeconds: number;
  /** Wait before the box first plays by itself, so it does not start the moment the scene shows. */
  readonly firstPlay: { readonly minSeconds: number; readonly maxSeconds: number };
  /** Silence between one play-through and the next. */
  readonly gap: { readonly minSeconds: number; readonly maxSeconds: number };
  readonly seed: number;
}

export interface MusicBoxPlayer {
  /** Advances with the scene, whether or not sound is on. */
  update(stepSeconds: number): void;
  /** The play-through under way, or undefined while the box is quiet. */
  readonly playback: MusicBoxPlayback | undefined;
  /** Starts playing now, if it is not already. */
  play(): void;
}

/**
 * When a music box plays and how far it has got. Its look and its sound both follow it, so
 * the box opens and turns even with sound off, and sound switched on mid-tune joins in.
 */
export function createMusicBoxPlayer(options: MusicBoxPlayerOptions): MusicBoxPlayer {
  const { tuneBeats, gap, leadInSeconds } = options;
  const random = new Random(options.seed);
  let untilNextPlay = random.float(options.firstPlay.minSeconds, options.firstPlay.maxSeconds);
  let playback: { id: number; tuneSeconds: number; beatSeconds: number } | undefined;
  let lastId = 0;

  const play = (): void => {
    if (playback) return;
    const tempo = random.float(1 - options.tempoVariation, 1 + options.tempoVariation);
    playback = { id: ++lastId, tuneSeconds: -leadInSeconds, beatSeconds: options.beatSeconds * tempo };
  };

  return {
    update(step) {
      if (playback) {
        playback.tuneSeconds += step;
        if (playback.tuneSeconds < tuneBeats * playback.beatSeconds) return;
        playback = undefined;
        untilNextPlay = random.float(gap.minSeconds, gap.maxSeconds);
        return;
      }
      untilNextPlay -= step;
      if (untilNextPlay <= 0) play();
    },
    get playback() {
      return playback;
    },
    play,
  };
}

export interface MusicBoxOptions {
  readonly gain: number;
  readonly tune: readonly MusicBoxNote[];
  /** Decides when the tune plays and how fast. */
  readonly player: Pick<MusicBoxPlayer, "playback">;
  readonly partials: readonly [SinePartial, ...SinePartial[]];
  /**
   * How long A5 (880 Hz) rings before dying away. Shorter, lighter tines ring for less
   * time, so higher notes are shortened by the square root of their pitch ratio.
   */
  readonly ringSecondsAtA5: number;
  /** -1 (left) .. 1 (right): where in the room the box stands. */
  readonly pan: number;
  /** Softens the brightest overtones, as from across the room. */
  readonly muffleHz: number;
}

/**
 * The sound of a wind-up music box, playing whenever its player says. Each note is a few
 * sines with a sharp pluck and a long fade, like a steel tine.
 */
export function createMusicBox(options: MusicBoxOptions): Sound {
  const { player, partials, ringSecondsAtA5 } = options;
  // In start order, so scheduling can walk them with one index.
  const notes = [...options.tune].sort((a, b) => a.startBeat - b.startBeat);
  let graph: { context: BaseAudioContext; bus: GainNode } | undefined;
  /** The play-through being scheduled, and its first note's time in audio time. */
  let scheduling: { id: number; firstNoteAt: number } | undefined;
  let nextNoteIndex = 0;

  const pluck = (context: BaseAudioContext, output: AudioNode, note: MusicBoxNote, at: number): void => {
    const hz = 440 * 2 ** ((note.midi - 69) / 12);
    const ringSeconds = ringSecondsAtA5 * Math.sqrt(880 / hz);
    playStruckTone(context, output, { hz, level: note.level, at, ringSeconds, partials });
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
    },

    update(_stepSeconds, audioTime) {
      const playback = player.playback;
      if (!graph || !playback) return;
      if (scheduling?.id !== playback.id) {
        // Pinned to audio time once, when first seen: a play-through that started while
        // sound was off is joined where it has got to.
        scheduling = { id: playback.id, firstNoteAt: audioTime - playback.tuneSeconds };
        nextNoteIndex = 0;
      }
      while (nextNoteIndex < notes.length) {
        const note = notes[nextNoteIndex]!;
        const at = scheduling.firstNoteAt + note.startBeat * playback.beatSeconds;
        if (at >= audioTime + LOOKAHEAD_SECONDS) return;
        // Notes whose time has passed are skipped, not played all at once.
        if (at >= audioTime) pluck(graph.context, graph.bus, note, at);
        nextNoteIndex++;
      }
    },

    dispose() {
      // Notes already scheduled ring on for a moment, but the scene's sounds have faded
      // out by now, so cutting them off is not heard.
      graph?.bus.disconnect();
      graph = undefined;
    },
  };
}

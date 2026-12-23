import { Random } from "../engine/random";
import type { Sound } from "../engine/types";
import type { MusicBoxSong } from "./musicBoxSong";
import { LOOKAHEAD_SECONDS } from "./randomEvents";
import { playStruckTone, type SinePartial } from "./struckTone";

/**
 * How far the notes may be off the player before they are moved back in line with it. Above
 * the quarter second the loop catches up in one frame (`MAX_FRAME_SECONDS` in loop.ts): those
 * steps all see the same audio time, so the two look that far apart without being so.
 */
const MAX_DRIFT_SECONDS = 0.3;

/** One plucked tine, timed in beats from the start of the tune. */
export interface MusicBoxNote {
  /** MIDI note number (60 = middle C). */
  readonly midi: number;
  readonly startBeat: number;
  /** 0..1, relative to the loudest note (the melody over the accompaniment). */
  readonly level: number;
}

/** One play-through of a song. */
export interface MusicBoxPlayback {
  /** Different for every play-through, so the sound can tell a new one from the last. */
  readonly id: number;
  /** Which of the player's songs, by index. */
  readonly songIndex: number;
  readonly song: MusicBoxSong;
  /** Seconds since the first note; negative while the box is still getting ready for it. */
  readonly tuneSeconds: number;
  readonly beatSeconds: number;
  /** Whether it replaced another song part-way, rather than starting from quiet. */
  readonly switched: boolean;
  /** Whether it follows straight on from the last song because the box is looping. */
  readonly continued: boolean;
}

export interface MusicBoxPlayerOptions {
  /** Played in turn, by itself and on every click, going back to the first after the last. */
  readonly songs: readonly [MusicBoxSong, ...MusicBoxSong[]];
  /** Each play-through runs this much slower or faster at random (0.04 = ±4%), as a spring-wound box does. */
  readonly tempoVariation: number;
  /** Seconds from the start of a play-through to its first note, while the box opens. */
  readonly leadInSeconds: number;
  /** The same when switching songs, while the box changes the figure on its turntable. */
  readonly switchLeadInSeconds: number;
  /** While looping: the pause between one song's end and the next one's first note. */
  readonly loopGapSeconds: number;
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
  /** Plays the next song now: from quiet, or in place of the one playing. */
  playNext(): void;
  /** Whether the songs follow one another without stopping, like a fully wound box. */
  readonly looping: boolean;
  /**
   * Turning it on starts the next song if the box is quiet. Turning it off lets the song
   * playing finish, then the box goes quiet as usual.
   */
  setLooping(looping: boolean): void;
}

/**
 * When a music box plays and how far it has got. Its look and its sound both follow it, so
 * the box opens and turns even with sound off, and sound switched on mid-tune joins in.
 */
export function createMusicBoxPlayer(options: MusicBoxPlayerOptions): MusicBoxPlayer {
  const { songs, gap } = options;
  const random = new Random(options.seed);
  let untilNextPlay = random.float(options.firstPlay.minSeconds, options.firstPlay.maxSeconds);
  let playback: (MusicBoxPlayback & { tuneSeconds: number }) | undefined;
  let lastId = 0;
  /** The song the next play-through starts; the first play is the first song. */
  let nextSongIndex = 0;
  let looping = false;

  const start = (how: "fromQuiet" | "switched" | "continued"): void => {
    const song = songs[nextSongIndex]!;
    const tempo = random.float(1 - options.tempoVariation, 1 + options.tempoVariation);
    const leadIn = {
      fromQuiet: options.leadInSeconds,
      switched: options.switchLeadInSeconds,
      continued: options.loopGapSeconds,
    }[how];
    playback = {
      id: ++lastId,
      songIndex: nextSongIndex,
      song,
      tuneSeconds: -leadIn,
      beatSeconds: song.beatSeconds * tempo,
      switched: how === "switched",
      continued: how === "continued",
    };
    nextSongIndex = (nextSongIndex + 1) % songs.length;
  };
  const playNext = (): void => start(playback ? "switched" : "fromQuiet");
  const goQuiet = (): void => {
    playback = undefined;
    untilNextPlay = random.float(gap.minSeconds, gap.maxSeconds);
  };

  return {
    update(step) {
      if (playback) {
        playback.tuneSeconds += step;
        if (playback.tuneSeconds < playback.song.beats * playback.beatSeconds) return;
        // Looping, the next song is under way at once: its lead-in is the pause between,
        // so the box stays open and only swaps its figure.
        if (looping) start("continued");
        else goQuiet();
        return;
      }
      untilNextPlay -= step;
      if (untilNextPlay <= 0) playNext();
    },
    get playback() {
      return playback;
    },
    playNext,
    get looping() {
      return looping;
    },
    setLooping(value) {
      looping = value;
      if (looping && !playback) start("fromQuiet");
      // A song queued only by the loop, still in its pause, is called off.
      if (!looping && playback?.continued && playback.tuneSeconds < 0) goQuiet();
    },
  };
}

export interface MusicBoxOptions {
  readonly gain: number;
  /** Decides which song plays, when and how fast, and whether it keeps going. */
  readonly player: Pick<MusicBoxPlayer, "playback" | "looping">;
  /** The small "カチッ" of the cylinder changing when the song is switched part-way. */
  readonly switchClick: MechanismTick;
  /**
   * Winding the key to set it looping: a quick run of ratchet ticks, "ジジジ". Letting it
   * go is a single tick.
   */
  readonly winding: MechanismTick & { readonly ticks: number; readonly spacingSeconds: number };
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

/** A dry metal tick of the box's works, well under the notes. */
export interface MechanismTick {
  readonly hz: number;
  readonly level: number;
  readonly ringSeconds: number;
}

/**
 * The sound of a wind-up music box, playing whenever its player says. Each note is a few
 * sines with a sharp pluck and a long fade, like a steel tine.
 */
export function createMusicBox(options: MusicBoxOptions): Sound {
  const { player, partials, ringSecondsAtA5, switchClick, winding } = options;
  let graph: { context: BaseAudioContext; bus: GainNode } | undefined;
  /** Whether it was looping last time round, to hear the key being wound or let go. */
  let wasLooping = false;

  const tick = (context: BaseAudioContext, output: AudioNode, sound: MechanismTick, at: number): void => {
    playStruckTone(context, output, {
      hz: sound.hz,
      level: sound.level,
      at,
      ringSeconds: sound.ringSeconds,
      partials: [{ ratio: 1, weight: 1, decayScale: 1 }, { ratio: 2.7, weight: 0.6, decayScale: 0.5 }],
    });
  };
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
      // Sound switched on while already looping: the winding happened unheard.
      wasLooping = player.looping;
    },

    update(_stepSeconds, audioTime) {
      if (!graph) return;
      if (player.looping !== wasLooping) {
        wasLooping = player.looping;
        const ticks = wasLooping ? winding.ticks : 1;
        for (let i = 0; i < ticks; i++) tick(graph.context, graph.bus, winding, audioTime + 0.01 + i * winding.spacingSeconds);
      }
      const playback = player.playback;
      if (!playback) return;
      const firstNoteAt = audioTime - playback.tuneSeconds;
      if (scheduling?.id !== playback.id) {
        // Pinned to audio time when first seen, not every step, so the notes keep the audio
        // clock's steady beat: a play-through that started while sound was off is joined
        // where it has got to.
        scheduling = { id: playback.id, firstNoteAt };
        nextNoteIndex = 0;
        // Only for a switch heard as it happens, not one joined later on.
        if (playback.switched && audioTime - scheduling.firstNoteAt < 0) {
          tick(graph.context, graph.bus, switchClick, audioTime + 0.01);
        }
      } else if (Math.abs(firstNoteAt - scheduling.firstNoteAt) > MAX_DRIFT_SECONDS) {
        // The player went on while sound was off and the audio clock stood still: join it
        // where it has got to. `nextNoteIndex` stays, as the notes before it are already
        // scheduled and would sound twice.
        scheduling.firstNoteAt = firstNoteAt;
      }
      // A song's notes are in start order (arrangeForMusicBox), so one index walks them.
      const notes = playback.song.tune;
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

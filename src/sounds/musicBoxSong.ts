import type { MusicBoxNote } from "./musicBox";

/** A tune arranged for a music box, ready to play. */
export interface MusicBoxSong {
  readonly title: string;
  /** In start order. */
  readonly tune: readonly MusicBoxNote[];
  /** Length in beats; the silence after the last note counts towards it. */
  readonly beats: number;
  /** Seconds per beat at the box's usual speed. */
  readonly beatSeconds: number;
}

/** A note such as "C4" (middle C), "F#4" or "Bb3". */
export type NoteName = `${"A" | "B" | "C" | "D" | "E" | "F" | "G"}${"" | "#" | "b"}${number}`;

/** A line of music as (note, length in beats); null is a rest. */
export type MusicLine = readonly (readonly [NoteName | null, number])[];

export interface Arrangement {
  readonly title: string;
  readonly beatSeconds: number;
  readonly melody: MusicLine;
  /** The accompaniment under it, played more quietly. */
  readonly bass: MusicLine;
  /**
   * Semitones to move everything by. Tunes are written where they are usually sung and
   * moved up to where music box tines sit.
   */
  readonly transpose: number;
}

const SEMITONES = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 } as const;
/** Quieter than the melody, so the tune stays on top. */
const BASS_LEVEL = 0.45;

export function midiOf(name: NoteName): number {
  const match = /^([A-G])(#|b)?(-?\d+)$/.exec(name);
  if (!match) throw new Error(`Not a note name: ${name}`);
  const [, letter, accidental, octave] = match;
  const shift = accidental === "#" ? 1 : accidental === "b" ? -1 : 0;
  return 12 * (Number(octave) + 1) + SEMITONES[letter as keyof typeof SEMITONES] + shift;
}

export function arrangeForMusicBox(arrangement: Arrangement): MusicBoxSong {
  const notes: MusicBoxNote[] = [];
  const addLine = (line: MusicLine, level: number): number => {
    let beat = 0;
    for (const [name, length] of line) {
      if (name !== null) notes.push({ midi: midiOf(name) + arrangement.transpose, startBeat: beat, level });
      beat += length;
    }
    return beat;
  };
  const beats = Math.max(addLine(arrangement.melody, 1), addLine(arrangement.bass, BASS_LEVEL));
  notes.sort((a, b) => a.startBeat - b.startBeat);
  return { title: arrangement.title, tune: notes, beats, beatSeconds: arrangement.beatSeconds };
}

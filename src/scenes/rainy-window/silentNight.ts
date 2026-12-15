import type { MusicBoxNote } from "../../sounds/musicBox";

/**
 * "Stille Nacht" (Silent Night, きよしこの夜; Franz Xaver Gruber, 1818, in the public
 * domain), arranged for a music box: the melody, and the chord's root under the first beat
 * of each bar. In C major, an octave up, where music box tines sit. One beat is an eighth
 * note of the 6/8 time.
 */

const C5 = 72;
// Semitones from C5 for the notes the tune uses.
const PITCH = { D4: -10, F4: -7, G4: -5, C4: -12, E4: -8, A4: -3, B4: -1, C5: 0, D5: 2, E5: 4, F5: 5 } as const;
type Pitch = keyof typeof PITCH;

/** The melody as (note, length in eighths), an octave below where it plays. */
const MELODY: readonly (readonly [Pitch, number])[] = [
  // Silent night, holy night
  ["G4", 3], ["A4", 1], ["G4", 2], ["E4", 6],
  ["G4", 3], ["A4", 1], ["G4", 2], ["E4", 6],
  // All is calm, all is bright
  ["D5", 4], ["D5", 2], ["B4", 6],
  ["C5", 4], ["C5", 2], ["G4", 6],
  // Round yon virgin mother and child
  ["A4", 4], ["A4", 2], ["C5", 3], ["B4", 1], ["A4", 2],
  ["G4", 3], ["A4", 1], ["G4", 2], ["E4", 6],
  // Holy infant so tender and mild
  ["A4", 4], ["A4", 2], ["C5", 3], ["B4", 1], ["A4", 2],
  ["G4", 3], ["A4", 1], ["G4", 2], ["E4", 6],
  // Sleep in heavenly peace
  ["D5", 4], ["D5", 2], ["F5", 3], ["D5", 1], ["B4", 2],
  ["C5", 6], ["E5", 6],
  // Sleep in heavenly peace
  ["C5", 3], ["G4", 1], ["E4", 2], ["G4", 3], ["F4", 1], ["D4", 2],
  ["C4", 12],
];

/** Root of each bar's chord (six eighths a bar), an octave below the melody. */
const BASS: readonly Pitch[] = [
  "C4", "C4", "C4", "C4", "G4", "G4", "C4", "C4",
  "F4", "F4", "C4", "C4", "F4", "F4", "C4", "C4",
  "G4", "G4", "C4", "C4", "C4", "G4", "C4", "C4",
];

const EIGHTHS_PER_BAR = 6;
const OCTAVE = 12;

function buildTune(): MusicBoxNote[] {
  const notes: MusicBoxNote[] = [];
  let beat = 0;
  for (const [pitch, length] of MELODY) {
    notes.push({ midi: C5 + OCTAVE + PITCH[pitch], startBeat: beat, level: 1 });
    beat += length;
  }
  BASS.forEach((pitch, bar) => {
    // Quieter than the melody, so the tune stays on top.
    notes.push({ midi: C5 + PITCH[pitch], startBeat: bar * EIGHTHS_PER_BAR, level: 0.45 });
  });
  return notes;
}

export const SILENT_NIGHT: readonly MusicBoxNote[] = buildTune();
/** 24 bars; the final note rings through the last two. */
export const SILENT_NIGHT_BEATS = BASS.length * EIGHTHS_PER_BAR;

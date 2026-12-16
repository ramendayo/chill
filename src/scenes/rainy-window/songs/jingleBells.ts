import { arrangeForMusicBox } from "../../../sounds/musicBoxSong";

/**
 * "Jingle Bells" (ジングル・ベル; James Lord Pierpont, 1857): the chorus, slowed down to
 * suit a music box in a quiet room. One beat is an eighth note of the 4/4 time, eight to a
 * bar; the bass plays each chord's root and fifth on the first and third beats.
 */
const JINGLE_ALL_THE_WAY = [
  // Jingle bells, jingle bells, jingle all the way
  ["E5", 2], ["E5", 2], ["E5", 4],
  ["E5", 2], ["E5", 2], ["E5", 4],
  ["E5", 2], ["G5", 2], ["C5", 3], ["D5", 1],
  ["E5", 8],
  // Oh what fun it is to ride in a one horse open sleigh
  ["F5", 2], ["F5", 2], ["F5", 3], ["F5", 1],
  ["F5", 2], ["E5", 2], ["E5", 2], ["E5", 1], ["E5", 1],
] as const;

/** Each bar's chord root and fifth. */
const CHORDS = [
  ["C3", "G3"], ["C3", "G3"], ["C3", "G3"], ["C3", "G3"],
  ["F3", "C4"], ["C3", "G3"], ["D3", "A3"], ["G3", "D4"],
  ["C3", "G3"], ["C3", "G3"], ["C3", "G3"], ["C3", "G3"],
  ["F3", "C4"], ["C3", "G3"], ["G3", "D4"], ["C3", "G3"],
] as const;

export const JINGLE_BELLS = arrangeForMusicBox({
  title: "Jingle Bells",
  // About 120 quarters a minute: well under its usual sleigh-ride pace.
  beatSeconds: 0.25,
  transpose: 12,
  melody: [
    ...JINGLE_ALL_THE_WAY,
    // ... hey!
    ["E5", 2], ["D5", 2], ["D5", 2], ["E5", 2],
    ["D5", 4], ["G5", 4],
    ...JINGLE_ALL_THE_WAY,
    ["G5", 2], ["G5", 2], ["F5", 2], ["D5", 2],
    ["C5", 8],
  ],
  bass: CHORDS.flatMap(([root, fifth]) => [[root, 4], [fifth, 4]] as const),
});

import { arrangeForMusicBox } from "../../../sounds/musicBoxSong";

/**
 * "Stille Nacht" (Silent Night, きよしこの夜; Franz Xaver Gruber, 1818): the melody, and the
 * chord's root under the first beat of each bar. In C major. One beat is an eighth note of
 * the 6/8 time, six to a bar.
 */
export const SILENT_NIGHT = arrangeForMusicBox({
  title: "Silent Night",
  // About 66 dotted quarters a minute, a slow lullaby.
  beatSeconds: 0.3,
  transpose: 12,
  melody: [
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
  ],
  bass: (["C3", "C3", "C3", "C3", "G3", "G3", "C3", "C3",
    "F3", "F3", "C3", "C3", "F3", "F3", "C3", "C3",
    "G3", "G3", "C3", "C3", "C3", "G3", "C3", "C3"] as const).map((root) => [root, 6] as const),
});

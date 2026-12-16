import { arrangeForMusicBox } from "../../../sounds/musicBoxSong";

/**
 * "O Tannenbaum" (O Christmas Tree, もみの木; German folk tune, words by Ernst Anschütz,
 * 1824), moved from its usual F to C. One beat is an eighth note of the 3/4 time, six to a
 * bar; the first line comes back after the middle one.
 */
const FIRST_LINE = [
  // O Christmas tree, O Christmas tree
  ["C5", 1.5], ["C5", 0.5], ["C5", 3], ["D5", 1],
  ["E5", 1.5], ["E5", 0.5], ["E5", 3], ["E5", 1],
  // how lovely are thy branches
  ["D5", 1], ["E5", 1], ["F5", 2], ["B4", 2],
] as const;

export const O_CHRISTMAS_TREE = arrangeForMusicBox({
  title: "O Christmas Tree",
  // About 80 quarters a minute, unhurried.
  beatSeconds: 0.37,
  transpose: 12,
  melody: [
    ["G4", 2],
    ...FIRST_LINE,
    ["D5", 2], ["C5", 2], [null, 2],
    // Not only green when summer's here, but also when it's snowing
    ["G5", 1], ["G5", 1], ["E5", 3], ["A5", 1],
    ["G5", 1], ["G5", 1], ["F5", 3], ["F5", 1],
    ["F5", 1], ["F5", 1], ["D5", 3], ["G5", 1],
    ["F5", 1], ["F5", 1], ["E5", 2], ["G4", 2],
    ...FIRST_LINE,
    ["D5", 2], ["C5", 4],
  ],
  bass: [
    [null, 2],
    ...(["C3", "C3", "G3", "C3", "C3", "G3", "G3", "C3", "C3", "C3", "G3", "C3"] as const).map(
      (root) => [root, 6] as const,
    ),
  ],
});

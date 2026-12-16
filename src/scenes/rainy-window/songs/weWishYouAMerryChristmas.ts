import { arrangeForMusicBox } from "../../../sounds/musicBoxSong";

/**
 * "We Wish You a Merry Christmas" (English West Country carol): the refrain and the
 * "Good tidings" line, in C. One beat is an eighth note of the 3/4 time, six to a bar.
 */
export const WE_WISH_YOU_A_MERRY_CHRISTMAS = arrangeForMusicBox({
  title: "We Wish You a Merry Christmas",
  // About 100 quarters a minute, cheerful but not hurried.
  beatSeconds: 0.3,
  transpose: 12,
  melody: [
    ["G4", 2],
    // We wish you a merry Christmas, we wish you a merry Christmas
    ["C5", 2], ["C5", 1], ["D5", 1], ["C5", 1], ["B4", 1],
    ["A4", 2], ["A4", 2], ["A4", 2],
    ["D5", 2], ["D5", 1], ["E5", 1], ["D5", 1], ["C5", 1],
    ["B4", 2], ["G4", 2], ["G4", 2],
    // we wish you a merry Christmas and a happy new year
    ["E5", 2], ["E5", 1], ["F5", 1], ["E5", 1], ["D5", 1],
    ["C5", 2], ["A4", 2], ["G4", 1], ["G4", 1],
    ["A4", 2], ["D5", 2], ["B4", 2],
    ["C5", 4], ["G4", 2],
    // Good tidings we bring to you and your kin
    ["C5", 2], ["C5", 2], ["C5", 2],
    ["B4", 4], ["B4", 2],
    ["C5", 2], ["B4", 2], ["A4", 2],
    ["G4", 4], ["D5", 2],
    // good tidings for Christmas and a happy new year
    ["E5", 2], ["D5", 2], ["C5", 2],
    ["G5", 2], ["G4", 2], ["G4", 1], ["G4", 1],
    ["A4", 2], ["D5", 2], ["B4", 2],
    ["C5", 6],
  ],
  bass: [
    [null, 2],
    ["C3", 6], ["F3", 6], ["D3", 6], ["G3", 6],
    ["E3", 6], ["A3", 6], ["F3", 2], ["G3", 4], ["C3", 6],
    ["C3", 6], ["G3", 6], ["A3", 6], ["G3", 6],
    ["C3", 6], ["C3", 6], ["F3", 2], ["G3", 4], ["C3", 6],
  ],
});

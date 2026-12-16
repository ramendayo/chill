import type { MusicBoxFigure } from "../../effects/openingMusicBox";
import type { MusicBoxSong } from "../../sounds/musicBoxSong";
import { JINGLE_BELLS } from "./songs/jingleBells";
import { O_CHRISTMAS_TREE } from "./songs/oChristmasTree";
import { SILENT_NIGHT } from "./songs/silentNight";
import { WE_WISH_YOU_A_MERRY_CHRISTMAS } from "./songs/weWishYouAMerryChristmas";

// Palette slots of the Christmas look (tools/scenes/rainy_window_christmas.py).
const DARKEST = 0;
const RED = 7;
const SNOW_SHADE = 8;
const SNOW = 9;
const DARK_WOOD = 10;
const GOLD = 13;
const PALE_GOLD = 14;
const FIR = 15;
const FIR_LIGHT = 16;

/** A song and the figure that turns on the box while it plays, so a switch can be seen too. */
export interface MusicBoxPiece {
  readonly song: MusicBoxSong;
  readonly figure: MusicBoxFigure;
}

const STAR: MusicBoxFigure = {
  kind: "flat",
  sprite: ["...#...", "...#...", "#######", ".#####.", "..###..", ".##.##.", ".#...#.", "...#..."],
  front: PALE_GOLD,
  back: GOLD,
};

const FIR_TREE: MusicBoxFigure = {
  kind: "turned",
  rows: [
    { half: 0, light: PALE_GOLD, shade: PALE_GOLD }, // star
    ...[0, 1, 1, 2, 2, 3].map((half) => ({ half, light: FIR_LIGHT, shade: FIR })),
  ],
  marks: [
    { row: 3, angle: 0.9, color: RED },
    { row: 4, angle: -2.2, color: GOLD },
    { row: 6, angle: 2.4, color: RED },
  ],
};

const BELL: MusicBoxFigure = {
  kind: "turned",
  rows: [
    { half: 1, light: FIR_LIGHT, shade: FIR }, // a sprig of holly: a red bow would vanish on the lining
    { half: 0, light: GOLD, shade: DARK_WOOD }, // loop it hangs from
    ...[1, 1, 2, 2, 3].map((half) => ({ half, light: PALE_GOLD, shade: GOLD })),
    { half: 3, light: GOLD, shade: DARK_WOOD }, // the lip, in its own shadow
  ],
  marks: [],
};

const SNOWMAN: MusicBoxFigure = {
  kind: "turned",
  rows: [
    { half: 1, light: DARKEST, shade: DARKEST }, // hat
    { half: 2, light: DARKEST, shade: DARKEST }, // brim
    { half: 1, light: SNOW, shade: SNOW_SHADE }, // head
    { half: 1, light: SNOW, shade: SNOW_SHADE },
    { half: 2, light: RED, shade: DARK_WOOD }, // scarf
    { half: 2, light: SNOW, shade: SNOW_SHADE }, // body
    { half: 2, light: SNOW, shade: SNOW_SHADE },
    { half: 2, light: SNOW, shade: SNOW_SHADE },
  ],
  marks: [
    { row: 2, angle: -0.5, color: DARKEST }, // eyes
    { row: 2, angle: 0.5, color: DARKEST },
    { row: 3, angle: 0, color: GOLD }, // nose
    { row: 5, angle: 0, color: DARKEST }, // buttons
    { row: 7, angle: 0, color: DARKEST },
  ],
};

/**
 * What the music box plays, in this order: quiet and lively tunes take turns, so a switch is
 * easy to hear. All are old enough to be in the public domain, and each arrangement here
 * is written out for this project.
 */
export const MUSIC_BOX_PROGRAM: readonly [MusicBoxPiece, ...MusicBoxPiece[]] = [
  { song: SILENT_NIGHT, figure: STAR },
  { song: O_CHRISTMAS_TREE, figure: FIR_TREE },
  { song: JINGLE_BELLS, figure: BELL },
  { song: WE_WISH_YOU_A_MERRY_CHRISTMAS, figure: SNOWMAN },
];

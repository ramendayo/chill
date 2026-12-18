import type { SleighTeam } from "../../effects/sleighFlight";

// Palette slots of the Christmas look (tools/scenes/rainy_window_christmas.py).
const SILVER = 5;
const RED = 7;
const SNOW = 9;
const WOOD = 11;
const LIGHT_WOOD = 12;
const GOLD = 13;
const PALE_GOLD = 14;

/**
 * Santa in his sleigh with a sack of presents behind him, pulled by two reindeer, the
 * leader's nose glowing red. Far off across the town, so it is only a few pixels tall,
 * but in colour: a dark silhouette would be lost against the moonless sky.
 */
export const SLEIGH_TEAM: SleighTeam = {
  sleigh: [
    "....w......",
    "...rrr.....",
    "kk.ffw.....",
    "kkkrrrr....",
    "rrrrrrrrrrg",
    "grrrrrrrrr.",
    ".ggggggggg.",
    "..s.....s..",
    ".sssssssssg",
  ],
  reindeer: [
    [
      ".....a.a",
      "......bb",
      ".bbbbbb.",
      ".bbbb...",
      ".b..b...",
    ],
    [
      ".....a.a",
      "......bb",
      ".bbbbbb.",
      ".bbbb...",
      "b....b..",
    ],
  ],
  reindeerCount: 2,
  firstReindeer: { x: 12, y: 0 },
  reindeerStep: { x: 8, y: -1 },
  reins: { from: { x: 11, y: 3 }, to: { x: 14, y: 2 }, color: GOLD },
  leadNose: { at: { x: 8, y: 1 }, color: RED },
  sparkleFrom: { x: 0, y: 6 },
  colors: { w: SNOW, r: RED, k: LIGHT_WOOD, f: PALE_GOLD, g: GOLD, s: SILVER, a: LIGHT_WOOD, b: WOOD },
};

import type { FrameBuffer } from "./framebuffer";
import type { PaletteIndex, Point, Rect, SceneSounds } from "./types";

// 9x7 speaker drawn in one palette colour: sound waves while on, a small cross while off.
const SPEAKER_ON = [
  "...#.....",
  "..##...#.",
  "####.#..#",
  "####..#.#",
  "####.#..#",
  "..##...#.",
  "...#.....",
] as const;
const SPEAKER_OFF = [
  "...#.....",
  "..##.....",
  "####.#.#.",
  "####..#..",
  "####.#.#.",
  "..##.....",
  "...#.....",
] as const;

/** Extra pixels around the sprite that still count as a hit; 9x7 is small to aim for. */
const HIT_MARGIN = 2;

export interface SoundButton {
  readonly area: Rect;
  draw(frame: FrameBuffer, isOn: boolean): void;
}

/**
 * The speaker that switches sound on and off. It is drawn on top of the scene by the
 * engine rather than being part of a scene's art, so every scene with sound gets the same
 * control; scenes only choose where it goes and its colours.
 */
export function createSoundButton(options: SceneSounds["button"]): SoundButton {
  const { position, color, mutedColor } = options;
  const width = SPEAKER_ON[0].length;
  const height = SPEAKER_ON.length;

  return {
    area: {
      x: position.x - HIT_MARGIN,
      y: position.y - HIT_MARGIN,
      w: width + HIT_MARGIN * 2,
      h: height + HIT_MARGIN * 2,
    },
    draw(frame, isOn) {
      drawSprite(frame, isOn ? SPEAKER_ON : SPEAKER_OFF, position, isOn ? color : mutedColor);
    },
  };
}

function drawSprite(frame: FrameBuffer, rows: readonly string[], origin: Point, color: PaletteIndex): void {
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === "#") frame.plot(origin.x + x, origin.y + y, color);
    }
  });
}

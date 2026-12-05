import type { AudioOutput } from "./audio";
import type { FrameBuffer } from "./framebuffer";
import { containsPoint } from "./geometry";
import type { OverlayStyle, PaletteIndex, Point, Rect } from "./types";

/** A small one-colour sprite: "#" is drawn, anything else is left alone. */
type Sprite = readonly string[];

// 9x7 speaker: sound waves while on, a small cross while off.
const SPEAKER_ON: Sprite = [
  "...#.....",
  "..##...#.",
  "####.#..#",
  "####..#.#",
  "####.#..#",
  "..##...#.",
  "...#.....",
];
const SPEAKER_OFF: Sprite = [
  "...#.....",
  "..##.....",
  "####.#.#.",
  "####..#..",
  "####.#.#.",
  "..##.....",
  "...#.....",
];
// 7x7 "next" chevrons, the same height as the speaker so the row lines up.
const NEXT_SCENE: Sprite = [
  ".......",
  "#...#..",
  "##..##.",
  "###.###",
  "##..##.",
  "#...#..",
  ".......",
];

/** Extra pixels around a sprite that still count as a hit; these sprites are small to aim for. */
const HIT_MARGIN = 2;
/** Space between sprites: twice the hit margin, so neighbouring hit areas touch but never overlap. */
const GAP = HIT_MARGIN * 2;

export interface OverlayButton {
  readonly area: Rect;
  onClick(): void;
  draw(frame: FrameBuffer, hovered: boolean): void;
}

export interface OverlayActions {
  /** Shows the speaker; omit for a silent scene. */
  readonly audio?: AudioOutput | undefined;
  /** Shows the next-scene button; omit when there is only one scene. */
  readonly nextScene?: (() => void) | undefined;
}

export interface Overlay {
  /** The button under `point`, if any. */
  buttonAt(point: Point): OverlayButton | undefined;
  draw(frame: FrameBuffer, hovered: OverlayButton | undefined): void;
}

/**
 * The engine's own controls, drawn on top of the scene in a row that ends at
 * `style.position`: the speaker on the right, the next-scene button to its left. They are
 * not part of a scene's art, so every scene gets the same controls; scenes only choose
 * where they go and their colours.
 */
export function createOverlay(style: OverlayStyle, actions: OverlayActions): Overlay {
  const buttons: OverlayButton[] = [];
  /** Left edge of the next sprite to place; the row grows leftwards from the speaker. */
  let right = style.position.x + SPEAKER_ON[0]!.length;
  const place = (sprite: Sprite): Point => {
    right -= sprite[0]!.length;
    const origin = { x: right, y: style.position.y };
    right -= GAP;
    return origin;
  };

  const { audio, nextScene } = actions;
  if (audio) {
    const origin = place(SPEAKER_ON);
    buttons.push({
      area: hitArea(origin, SPEAKER_ON),
      onClick: () => audio.setOn(!audio.isOn),
      // No hover highlight: the on/off look already says what a click will do.
      draw: (frame) => drawSprite(frame, audio.isOn ? SPEAKER_ON : SPEAKER_OFF, origin, audio.isOn ? style.color : style.dimColor),
    });
  }
  if (nextScene) {
    const origin = place(NEXT_SCENE);
    buttons.push({
      area: hitArea(origin, NEXT_SCENE),
      onClick: nextScene,
      // Dim until pointed at, so it stays out of the way of the scene.
      draw: (frame, hovered) => drawSprite(frame, NEXT_SCENE, origin, hovered ? style.color : style.dimColor),
    });
  }

  return {
    buttonAt: (point) => buttons.find((button) => containsPoint(button.area, point)),
    draw(frame, hovered) {
      for (const button of buttons) button.draw(frame, button === hovered);
    },
  };
}

function hitArea(origin: Point, sprite: Sprite): Rect {
  return {
    x: origin.x - HIT_MARGIN,
    y: origin.y - HIT_MARGIN,
    w: sprite[0]!.length + HIT_MARGIN * 2,
    h: sprite.length + HIT_MARGIN * 2,
  };
}

function drawSprite(frame: FrameBuffer, sprite: Sprite, origin: Point, color: PaletteIndex): void {
  sprite.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      if (row[x] === "#") frame.plot(origin.x + x, origin.y + y, color);
    }
  });
}

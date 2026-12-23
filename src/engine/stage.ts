import type { AudioOutput } from "./audio";
import { ditherOn } from "./dither";
import { FrameBuffer } from "./framebuffer";
import { createOverlay, type OverlayButton } from "./overlay";
import type { SceneRuntime } from "./scene";
import type { Point } from "./types";

export interface StageOptions {
  /** The page's audio output; the speaker switches it on and off. */
  readonly audio: AudioOutput;
  /** Shows the next-scene button; omit when there is only one scene. */
  readonly nextScene?: (() => void) | undefined;
  /** Lets the scene's click handlers switch to another look of the scene (see `SceneControls`). */
  readonly switchScene: (id: string) => void;
}

/**
 * Everything that belongs to the scene on show: its frame buffer (bound to the scene's
 * palette) and the engine controls drawn over it. The audio output is the page's and
 * outlives the stage; the stage only switches it on and off.
 */
export interface Stage {
  readonly scene: SceneRuntime;
  update(stepSeconds: number): void;
  /**
   * `visibility` 0..1 dithers the whole picture towards the scene's background colour,
   * for switching scenes. Two scenes have different palettes, so they cannot be mixed
   * pixel by pixel; instead one dithers out to its background and the next dithers in.
   */
  render(context: CanvasRenderingContext2D, visibility: number): void;
  /**
   * Tells the stage where the pointer is (`null` when it left), so the control under it
   * can light up, and returns whether a click there would do something (for the cursor).
   */
  hover(point: Point | null): boolean;
  press(point: Point): void;
  /** Ends the press; `null` when the pointer was released outside the canvas. */
  release(point: Point | null): void;
}

export function createStage(scene: SceneRuntime, options: StageOptions): Stage {
  const { w, h } = scene.meta.size;
  const frame = new FrameBuffer(w, h, scene.palette);
  const overlay = createOverlay(scene.overlay, {
    // A silent scene shows no speaker.
    audio: scene.sounds && options.audio,
    nextScene: options.nextScene,
  });
  const background = scene.palette.color(scene.meta.background);
  let hovered: OverlayButton | undefined;
  // A control fires on release, and only if the press also started on it, so a drag that
  // merely ends on a control does nothing.
  let pressed: OverlayButton | undefined;

  return {
    scene,
    update(stepSeconds) {
      scene.update(stepSeconds);
    },
    render(context, visibility) {
      scene.draw(frame);
      overlay.draw(frame, hovered);
      if (visibility < 1) {
        const pixels = frame.pixels;
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            if (!ditherOn(x, y, visibility)) pixels[y * w + x] = background;
          }
        }
      }
      frame.present(context);
    },
    hover(point) {
      hovered = point ? overlay.buttonAt(point) : undefined;
      return !!hovered || (!!point && !!scene.hotspotAt(point));
    },
    press(point) {
      pressed = overlay.buttonAt(point);
      // Controls sit on top of the scene, so they take the click instead of whatever is under them.
      if (!pressed) scene.click(point, { switchScene: options.switchScene });
    },
    release(point) {
      if (pressed && point && overlay.buttonAt(point) === pressed) pressed.onClick();
      pressed = undefined;
    },
  };
}

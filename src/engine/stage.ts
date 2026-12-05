import type { AudioOutput } from "./audio";
import { FrameBuffer } from "./framebuffer";
import { containsPoint } from "./geometry";
import type { SceneRuntime } from "./scene";
import { createSoundButton, type SoundButton } from "./soundButton";
import type { Point } from "./types";

/**
 * Everything that belongs to the scene on show: its frame buffer (bound to the scene's
 * palette) and the engine controls drawn over it. The audio output is the page's and
 * outlives the stage; the stage only switches it on and off.
 *
 * Input and the loop talk to the stage instead of to a scene directly, so the scene on
 * show can later be replaced without rewiring them.
 */
export interface Stage {
  readonly scene: SceneRuntime;
  update(stepSeconds: number): void;
  render(context: CanvasRenderingContext2D): void;
  /** Whether a click at `point` would do something (for the pointer cursor). */
  isClickable(point: Point): boolean;
  press(point: Point): void;
  release(point: Point): void;
}

export function createStage(scene: SceneRuntime, audio: AudioOutput): Stage {
  const { w, h } = scene.meta.size;
  const frame = new FrameBuffer(w, h, scene.palette);
  // A silent scene shows no speaker.
  const soundButton: SoundButton | undefined = scene.sounds && createSoundButton(scene.sounds.button);
  const isOnSoundButton = (point: Point): boolean => !!soundButton && containsPoint(soundButton.area, point);
  // The button toggles on release, and only if the press also started on it, so a drag
  // that merely ends on the speaker does not switch sound.
  let pressStartedOnSoundButton = false;

  return {
    scene,
    update(stepSeconds) {
      scene.update(stepSeconds);
    },
    render(context) {
      scene.draw(frame);
      soundButton?.draw(frame, audio.isOn);
      frame.present(context);
    },
    isClickable(point) {
      return isOnSoundButton(point) || !!scene.hotspotAt(point);
    },
    press(point) {
      pressStartedOnSoundButton = isOnSoundButton(point);
      // The button sits on top of the scene, so it takes the click instead of whatever is under it.
      if (!pressStartedOnSoundButton) scene.click(point);
    },
    release(point) {
      if (pressStartedOnSoundButton && isOnSoundButton(point)) {
        audio.setOn(!audio.isOn);
      }
      pressStartedOnSoundButton = false;
    },
  };
}

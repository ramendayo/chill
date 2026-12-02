import { createAudioOutput } from "./engine/audio";
import { createPixelDisplay } from "./engine/display";
import { FrameBuffer } from "./engine/framebuffer";
import { containsPoint } from "./engine/geometry";
import { attachPointerInput } from "./engine/input";
import { startLoop } from "./engine/loop";
import { loadScene } from "./engine/scene";
import { createSoundButton } from "./engine/soundButton";
import type { Point } from "./engine/types";
import { scenes } from "./scenes";

/** Simulation rate. Effects work in seconds, so this only sets how smooth motion is. */
const STEP_SECONDS = 1 / 60;
/** Fade when sound is switched on or off, or the tab is hidden. */
const AUDIO_FADE_SECONDS = 0.5;

async function main(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>("#screen");
  if (!canvas) {
    throw new Error("#screen canvas not found");
  }
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D context is not available");
  }

  const scene = await loadScene(scenes[0], import.meta.env.BASE_URL);
  const { w, h } = scene.meta.size;
  const display = createPixelDisplay(canvas, w, h);
  display.setBackground(scene.palette.hex(scene.meta.background));
  const frame = new FrameBuffer(w, h, scene.palette);
  // Stays silent until the visitor switches sound on (browsers require a user gesture).
  const sound = scene.sounds && {
    output: createAudioOutput(scene.sounds, { fadeSeconds: AUDIO_FADE_SECONDS }),
    button: createSoundButton(scene.sounds.button),
  };
  const isOnSoundButton = (point: Point): boolean => !!sound && containsPoint(sound.button.area, point);
  // The button toggles on release, and only if the press also started on it, so a drag
  // that merely ends on the speaker does not switch sound.
  let pressStartedOnSoundButton = false;

  attachPointerInput(canvas, {
    onMove: (point) => {
      const clickable = point && (isOnSoundButton(point) || scene.hotspotAt(point));
      canvas.style.cursor = clickable ? "pointer" : "";
    },
    onPress: (point) => {
      pressStartedOnSoundButton = isOnSoundButton(point);
      // The button sits on top of the scene, so it takes the click instead of whatever is under it.
      if (!pressStartedOnSoundButton) scene.click(point);
    },
    onRelease: (point) => {
      if (sound && pressStartedOnSoundButton && isOnSoundButton(point)) {
        sound.output.setOn(!sound.output.isOn);
      }
      pressStartedOnSoundButton = false;
    },
  });

  startLoop({
    stepSeconds: STEP_SECONDS,
    update: (step) => {
      scene.update(step);
      sound?.output.update(step);
    },
    render: () => {
      scene.draw(frame);
      sound?.button.draw(frame, sound.output.isOn);
      frame.present(context);
    },
  });
}

main().catch((error: unknown) => {
  console.error(error);
  document.body.textContent = "読み込みに失敗しました。コンソールを確認してください。";
  document.body.style.color = "#c2cad3";
});

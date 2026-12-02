import { createAudioOutput } from "./engine/audio";
import { createPixelDisplay } from "./engine/display";
import { FrameBuffer } from "./engine/framebuffer";
import { attachPointerInput } from "./engine/input";
import { startLoop } from "./engine/loop";
import { loadScene } from "./engine/scene";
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
  const audio = scene.sounds && createAudioOutput(scene.sounds, { fadeSeconds: AUDIO_FADE_SECONDS });

  attachPointerInput(canvas, {
    onMove: (point) => {
      canvas.style.cursor = point && scene.hotspotAt(point) ? "pointer" : "";
    },
    onPress: (point) => scene.click(point),
  });

  startLoop({
    stepSeconds: STEP_SECONDS,
    update: (step) => {
      scene.update(step);
      audio?.update(step);
    },
    render: () => {
      scene.draw(frame);
      frame.present(context);
    },
  });
}

main().catch((error: unknown) => {
  console.error(error);
  document.body.textContent = "読み込みに失敗しました。コンソールを確認してください。";
  document.body.style.color = "#c2cad3";
});

import { createAudioOutput } from "./engine/audio";
import { createPixelDisplay } from "./engine/display";
import { attachPointerInput } from "./engine/input";
import { startLoop } from "./engine/loop";
import { loadScene } from "./engine/scene";
import { createStage } from "./engine/stage";
import { scenes } from "./scenes";

/** Simulation rate. Effects work in seconds, so this only sets how smooth motion is. */
const STEP_SECONDS = 1 / 60;
/** Fade when sound is switched on or off, the tab is hidden, or the scene changes. */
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
  // Stays silent until the visitor switches sound on (browsers require a user gesture).
  const audio = createAudioOutput({ fadeSeconds: AUDIO_FADE_SECONDS });
  audio.play(scene.sounds);
  const stage = createStage(scene, audio);

  attachPointerInput(canvas, {
    onMove: (point) => {
      canvas.style.cursor = point && stage.isClickable(point) ? "pointer" : "";
    },
    onPress: (point) => stage.press(point),
    onRelease: (point) => stage.release(point),
  });

  startLoop({
    stepSeconds: STEP_SECONDS,
    update: (step) => {
      stage.update(step);
      audio.update(step);
    },
    render: () => stage.render(context),
  });
}

main().catch((error: unknown) => {
  console.error(error);
  document.body.textContent = "読み込みに失敗しました。コンソールを確認してください。";
  document.body.style.color = "#c2cad3";
});

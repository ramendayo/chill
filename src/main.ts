import { createAudioOutput } from "./engine/audio";
import { createPixelDisplay } from "./engine/display";
import { attachPointerInput } from "./engine/input";
import { startLoop } from "./engine/loop";
import { loadScene } from "./engine/scene";
import { createSceneHost, findScene } from "./engine/sceneHost";
import type { Point, SceneDefinition } from "./engine/types";
import { scenes } from "./scenes";

/** Simulation rate. Effects work in seconds, so this only sets how smooth motion is. */
const STEP_SECONDS = 1 / 60;
/** Fade when sound is switched on or off, the tab is hidden, or the scene changes. */
const AUDIO_FADE_SECONDS = 0.5;
/** Each half of a scene switch: the old scene dithering out, then the new one in. */
const SCENE_TRANSITION_SECONDS = 0.4;
/**
 * Query parameter naming the scene, e.g. `?scene=campfire`. A query rather than a path
 * because GitHub Pages serves only files that exist and has no fallback to index.html.
 */
const SCENE_PARAM = "scene";

async function main(): Promise<void> {
  const canvas = document.querySelector<HTMLCanvasElement>("#screen");
  if (!canvas) {
    throw new Error("#screen canvas not found");
  }
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Canvas 2D context is not available");
  }

  const first = await loadScene(sceneFromUrl(), import.meta.env.BASE_URL);
  const { w, h } = first.meta.size;
  const display = createPixelDisplay(canvas, w, h);
  display.setBackground(first.palette.hex(first.meta.background));
  // Stays silent until the visitor switches sound on (browsers require a user gesture).
  const audio = createAudioOutput({ fadeSeconds: AUDIO_FADE_SECONDS });
  audio.play(first.sounds);
  const host = createSceneHost({
    scenes,
    first,
    baseUrl: import.meta.env.BASE_URL,
    display,
    audio,
    transitionSeconds: SCENE_TRANSITION_SECONDS,
    onSceneShown: writeSceneToUrl,
  });

  let pointer: Point | null = null;
  attachPointerInput(canvas, {
    onMove: (point) => {
      pointer = point;
    },
    onPress: (point) => host.press(point),
    onRelease: (point) => host.release(point),
  });

  window.addEventListener("keydown", (event) => {
    // Leave browser shortcuts (Alt+← is "back") and held-down repeats alone.
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === "ArrowRight") host.next();
    else if (event.key === "ArrowLeft") host.previous();
  });

  startLoop({
    stepSeconds: STEP_SECONDS,
    update: (step) => {
      host.update(step);
      // Every step rather than on each move: a scene switch changes what is under a pointer
      // that stays still.
      canvas.style.cursor = host.hover(pointer) ? "pointer" : "";
      audio.update(step);
    },
    render: () => host.render(context),
  });
}

/**
 * The scene named in the URL, or the first one if it names none or an unknown one. A
 * variant (e.g. the rainy room at Christmas) is found too, so a reload keeps it.
 */
function sceneFromUrl(): SceneDefinition {
  const id = new URLSearchParams(window.location.search).get(SCENE_PARAM);
  return (id !== null && findScene(scenes, id)?.definition) || scenes[0];
}

/**
 * Keeps the URL pointing at the scene on show, so it can be shared or reloaded. Replaces
 * the history entry instead of adding one, so "back" leaves the site rather than
 * stepping through every scene visited.
 */
function writeSceneToUrl(id: string): void {
  const url = new URL(window.location.href);
  url.searchParams.set(SCENE_PARAM, id);
  window.history.replaceState(null, "", url);
}

main().catch((error: unknown) => {
  console.error(error);
  document.body.textContent = "読み込みに失敗しました。コンソールを確認してください。";
  document.body.style.color = "#c2cad3";
});

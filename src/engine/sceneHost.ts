import type { AudioOutput } from "./audio";
import type { PixelDisplay } from "./display";
import { loadScene, type SceneRuntime } from "./scene";
import { createStage, type Stage } from "./stage";
import type { Point, SceneDefinition } from "./types";

export interface SceneHostOptions {
  /** All scenes, in the order the next/previous controls step through them. */
  readonly scenes: readonly [SceneDefinition, ...SceneDefinition[]];
  /** The scene loaded first; already loaded so the page can size its display from it. */
  readonly first: SceneRuntime;
  readonly baseUrl: string;
  readonly display: PixelDisplay;
  readonly audio: AudioOutput;
  /** Seconds for the old scene to dither out, and again for the new one to dither in. */
  readonly transitionSeconds: number;
  /** Called once a scene has replaced the previous one (not for the first scene). */
  onSceneShown?(id: string): void;
}

/** Shows one scene at a time and switches between them; input and the loop go through it. */
export interface SceneHost {
  update(stepSeconds: number): void;
  render(context: CanvasRenderingContext2D): void;
  /** See `Stage.hover`. Always false during a switch. */
  hover(point: Point | null): boolean;
  press(point: Point): void;
  release(point: Point): void;
  /** Ignored while a switch is in progress, so rapid clicks do not pile up. */
  next(): void;
  previous(): void;
}

/**
 * - `showing`: the stage is in front; `visibility` climbs to 1 after a switch.
 * - `leaving`: the stage dithers out while the next scene loads; it keeps animating.
 */
type Phase = { readonly kind: "showing" } | { readonly kind: "leaving"; incoming?: SceneRuntime; failed?: boolean };

export function createSceneHost(options: SceneHostOptions): SceneHost {
  const { scenes, baseUrl, display, audio, transitionSeconds } = options;
  const canSwitch = scenes.length > 1;

  const createStageFor = (scene: SceneRuntime): Stage =>
    createStage(scene, { audio, nextScene: canSwitch ? () => switchBy(1) : undefined });

  let stage = createStageFor(options.first);
  let index = Math.max(0, scenes.indexOf(options.first.definition));
  let phase: Phase = { kind: "showing" };
  let visibility = 1;

  const switchBy = (offset: number): void => {
    if (!canSwitch || phase.kind !== "showing") return;
    const targetIndex = (index + offset + scenes.length) % scenes.length;
    const leaving: Phase = { kind: "leaving" };
    phase = leaving;
    // Loading runs while the current scene dithers out, so the wait is mostly hidden.
    loadScene(scenes[targetIndex]!, baseUrl).then(
      (scene) => {
        const { w, h } = scene.meta.size;
        if (w !== display.width || h !== display.height) {
          throw new Error(`Scene "${scene.definition.id}" is ${w}x${h}, but every scene must be ${display.width}x${display.height}`);
        }
        leaving.incoming = scene;
        index = targetIndex;
      },
    ).catch((error: unknown) => {
      // Stay on the current scene: it dithers back in once it has faded out.
      console.error(error);
      leaving.failed = true;
    });
  };

  /** Replaces the faded-out stage with the loaded scene; it dithers in from here. */
  const swapIn = (scene: SceneRuntime): void => {
    stage = createStageFor(scene);
    display.setBackground(scene.palette.hex(scene.meta.background));
    // The sound cross-fades while the new picture dithers in.
    audio.play(scene.sounds);
    options.onSceneShown?.(scene.definition.id);
  };

  return {
    update(stepSeconds) {
      stage.update(stepSeconds);
      const change = stepSeconds / transitionSeconds;
      if (phase.kind === "showing") {
        visibility = Math.min(1, visibility + change);
        return;
      }
      visibility = Math.max(0, visibility - change);
      if (visibility > 0) return;
      if (phase.incoming) swapIn(phase.incoming);
      if (phase.incoming || phase.failed) phase = { kind: "showing" };
      // Otherwise the next scene is still loading: hold on the background colour.
    },
    render(context) {
      stage.render(context, visibility);
    },
    hover(point) {
      return phase.kind === "showing" && stage.hover(point);
    },
    press(point) {
      if (phase.kind === "showing") stage.press(point);
    },
    release(point) {
      if (phase.kind === "showing") stage.release(point);
    },
    next: () => switchBy(1),
    previous: () => switchBy(-1),
  };
}

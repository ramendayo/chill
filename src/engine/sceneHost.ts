import type { AudioOutput } from "./audio";
import type { PixelDisplay } from "./display";
import { loadScene, type SceneRuntime } from "./scene";
import { createStage, type Stage } from "./stage";
import type { Point, SceneDefinition } from "./types";

export interface SceneHostOptions {
  /**
   * All scenes, in the order the next/previous controls step through them. Their
   * `variants` are not steps of their own; scenes switch to them by id.
   */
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
  /** See `Stage.release`. */
  release(point: Point | null): void;
  /** Ignored while a switch is in progress, so rapid clicks do not pile up. */
  next(): void;
  previous(): void;
}

/**
 * - `showing`: the stage is in front; `visibility` climbs to 1 after a switch.
 * - `leaving`: the stage dithers out while the next scene loads; it keeps animating.
 */
type Phase = { readonly kind: "showing" } | { readonly kind: "leaving"; incoming?: SceneRuntime; failed?: boolean };

/**
 * Finds a scene or one of its variants by id. `slot` is the place in `scenes` it is shown
 * in: a variant takes the place of the scene it belongs to.
 */
export function findScene(
  scenes: readonly SceneDefinition[],
  id: string,
): { readonly definition: SceneDefinition; readonly slot: number } | undefined {
  for (const [slot, scene] of scenes.entries()) {
    const definition = [scene, ...(scene.variants ?? [])].find((candidate) => candidate.id === id);
    if (definition) return { definition, slot };
  }
  return undefined;
}

export function createSceneHost(options: SceneHostOptions): SceneHost {
  const { scenes, baseUrl, display, audio, transitionSeconds } = options;
  const canStep = scenes.length > 1;

  const createStageFor = (scene: SceneRuntime): Stage =>
    createStage(scene, {
      audio,
      nextScene: canStep ? () => switchBy(1) : undefined,
      switchScene: (id) => switchToVariant(id),
    });

  let stage = createStageFor(options.first);
  let index = findScene(scenes, options.first.definition.id)?.slot ?? 0;
  let phase: Phase = { kind: "showing" };
  let visibility = 1;

  const switchBy = (offset: number): void => {
    if (!canStep) return;
    const targetIndex = (index + offset + scenes.length) % scenes.length;
    // Always the base definition: a variant is left behind once the visitor steps away.
    switchTo(scenes[targetIndex]!, targetIndex);
  };

  const switchToVariant = (id: string): void => {
    const found = findScene(scenes, id);
    // Only looks of the scene on show: a click must not jump elsewhere in the order.
    if (!found || found.slot !== index) {
      throw new Error(`"${id}" is not a look of the scene on show (${stage.scene.definition.id})`);
    }
    switchTo(found.definition, index);
  };

  const switchTo = (target: SceneDefinition, targetIndex: number): void => {
    if (phase.kind !== "showing") return;
    const leaving: Phase = { kind: "leaving" };
    phase = leaving;
    // Loading runs while the current scene dithers out, so the wait is mostly hidden.
    loadScene(target, baseUrl).then(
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
      // During a switch the press still has to end, in case loading fails and this stage stays.
      stage.release(phase.kind === "showing" ? point : null);
    },
    next: () => switchBy(1),
    previous: () => switchBy(-1),
  };
}

import type { SceneDefinition } from "../engine/types";
import { campfire } from "./campfire";
import { rainyWindow } from "./rainy-window";

/** All scenes, in the order they are offered. The first one is shown by default. */
export const scenes: readonly [SceneDefinition, ...SceneDefinition[]] = [rainyWindow, campfire];

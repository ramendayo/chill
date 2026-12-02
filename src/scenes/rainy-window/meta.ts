import { isRect } from "../../engine/assets";
import type { PaletteIndex, Rect, SceneMeta } from "../../engine/types";
import type { WindowLight } from "../../effects/windowLights";

/** The parts of scene.json only this scene uses (see scene_meta in tools/scene.py). */
export interface RainyWindowMeta {
  readonly glass: Rect;
  readonly panes: readonly Rect[];
  readonly windowLights: readonly WindowLight[];
  readonly windowLightOffColor: PaletteIndex;
}

export function readRainyWindowMeta(meta: SceneMeta): RainyWindowMeta {
  const fail = (what: string): never => {
    throw new Error(`rainy-window scene.json: ${what}; re-run tools/scene.py export`);
  };
  const paletteSize = meta.palette.length;
  const isPaletteIndex = (value: unknown): value is PaletteIndex =>
    Number.isInteger(value) && (value as number) >= 0 && (value as number) < paletteSize;
  const isWindowLight = (value: unknown): value is WindowLight =>
    isRect(value) && isPaletteIndex((value as Rect & { readonly color?: unknown }).color);

  const { glass, panes, windowLights, windowLightOffColor } = meta;
  if (!isRect(glass)) fail("glass must be {x, y, w, h}");
  if (!Array.isArray(panes) || !panes.every(isRect)) fail("panes must be a list of rects");
  if (!Array.isArray(windowLights) || !windowLights.every(isWindowLight)) {
    fail("windowLights must be a list of {x, y, w, h, color}");
  }
  if (!isPaletteIndex(windowLightOffColor)) fail("windowLightOffColor must be a palette index");

  return {
    glass: glass as Rect,
    panes: panes as Rect[],
    windowLights: windowLights as WindowLight[],
    windowLightOffColor: windowLightOffColor as PaletteIndex,
  };
}

import { isRect } from "../../engine/assets";
import type { PaletteIndex, Point, Rect, SceneMeta } from "../../engine/types";
import type { Bulb } from "../../effects/stringLights";
import type { WindowLight } from "../../effects/windowLights";

/**
 * tools/scene.py animates in frames shown for 90 ms each (the GIF's frame duration).
 * Timings are written as "frames of scene.py" so they can be checked against it.
 */
export const SCENE_PY_FRAME_SECONDS = 0.09;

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

/** What only the Christmas look's scene.json has (see tools/scenes/rainy_window_christmas.py). */
export interface ChristmasMeta {
  /** The fairy lights on the garland and the tree, in string order. */
  readonly bulbs: readonly Bulb[];
  readonly bulbDimColors: ReadonlyMap<PaletteIndex, PaletteIndex>;
  /** Inside of the snow globe's dome, and the top of the snow on its floor. */
  readonly snowGlobe: { readonly center: Point; readonly radius: number; readonly groundY: number };
  /** Bottom pixel of the candle's flame, just above the wick. */
  readonly candleFlame: Point;
  /** The music box's body as room.png draws it, and how tall its lid stands open. */
  readonly musicBox: {
    readonly x0: number;
    readonly x1: number;
    readonly top: number;
    readonly lidOpenHeight: number;
    /** Middle of the winding key's wings. */
    readonly key: Point;
  };
  /** The illuminations outside: one string per lit building, in the order it lights up. */
  readonly townLights: readonly (readonly Bulb[])[];
  /** Marshmallows floating in the cocoa mug, clipped to the cocoa surface. */
  readonly cocoaMarshmallows: {
    readonly surfaceY: number;
    readonly items: readonly { readonly x: number; readonly w: number; readonly h: number }[];
  };
}

export function readChristmasMeta(meta: SceneMeta): ChristmasMeta {
  const fail = (what: string): never => {
    throw new Error(`rainy-window-christmas scene.json: ${what}; re-run tools/scene.py export`);
  };
  const paletteSize = meta.palette.length;
  const isPaletteIndex = (value: unknown): value is PaletteIndex =>
    Number.isInteger(value) && (value as number) >= 0 && (value as number) < paletteSize;
  const isBulb = (value: unknown): value is Bulb => {
    const bulb = value as Partial<Record<"x" | "y" | "color", unknown>> | null;
    return !!bulb && Number.isInteger(bulb.x) && Number.isInteger(bulb.y) && isPaletteIndex(bulb.color);
  };
  const isDimPair = (value: unknown): value is { lit: PaletteIndex; dim: PaletteIndex } => {
    const pair = value as Partial<Record<"lit" | "dim", unknown>> | null;
    return !!pair && isPaletteIndex(pair.lit) && isPaletteIndex(pair.dim);
  };

  const { bulbs, bulbDimColors, snowGlobe, candleFlame, townLights, musicBox, cocoaMarshmallows } = meta;
  if (!Array.isArray(bulbs) || !bulbs.every(isBulb)) fail("bulbs must be a list of {x, y, color}");
  const isBulbString = (value: unknown): value is Bulb[] => Array.isArray(value) && value.every(isBulb);
  if (!Array.isArray(townLights) || !townLights.every(isBulbString)) {
    fail("townLights must be a list of lists of {x, y, color}");
  }
  if (!Array.isArray(bulbDimColors) || !bulbDimColors.every(isDimPair)) {
    fail("bulbDimColors must be a list of {lit, dim}");
  }

  const globe = snowGlobe as Partial<Record<"x" | "y" | "radius" | "groundY", unknown>> | null;
  if (!globe || ![globe.x, globe.y, globe.radius, globe.groundY].every(Number.isInteger)) {
    fail("snowGlobe must be {x, y, radius, groundY}");
  }
  const { x, y, radius, groundY } = globe as Record<"x" | "y" | "radius" | "groundY", number>;

  const box = musicBox as Partial<Record<"x0" | "x1" | "top" | "lidOpenHeight" | "key", unknown>> | null;
  const key = box?.key as Partial<Record<"x" | "y", unknown>> | null | undefined;
  if (!box || ![box.x0, box.x1, box.top, box.lidOpenHeight, key?.x, key?.y].every(Number.isInteger)) {
    fail("musicBox must be {x0, x1, top, lidOpenHeight, key: {x, y}}");
  }

  const flame = candleFlame as Partial<Record<"x" | "y", unknown>> | null;
  if (!flame || !Number.isInteger(flame.x) || !Number.isInteger(flame.y)) fail("candleFlame must be {x, y}");

  const cocoa = cocoaMarshmallows as Partial<Record<"surfaceY" | "items", unknown>> | null;
  const isMarshmallow = (value: unknown): value is { x: number; w: number; h: number } => {
    const item = value as Partial<Record<"x" | "w" | "h", unknown>> | null;
    return (
      !!item &&
      Number.isInteger(item.x) &&
      Number.isInteger(item.w) &&
      (item.w as number) > 0 &&
      Number.isInteger(item.h) &&
      (item.h as number) > 0
    );
  };
  if (
    !cocoa ||
    !Number.isInteger(cocoa.surfaceY) ||
    !Array.isArray(cocoa.items) ||
    cocoa.items.length === 0 ||
    !cocoa.items.every(isMarshmallow)
  ) {
    fail("cocoaMarshmallows must be {surfaceY, items: [{x, w, h}, ...]}");
  }

  return {
    snowGlobe: { center: { x, y }, radius, groundY },
    candleFlame: flame as Point,
    townLights: townLights as Bulb[][],
    musicBox: box as ChristmasMeta["musicBox"],
    bulbs: bulbs as Bulb[],
    bulbDimColors: new Map((bulbDimColors as { lit: PaletteIndex; dim: PaletteIndex }[]).map(({ lit, dim }) => [lit, dim])),
    cocoaMarshmallows: cocoa as ChristmasMeta["cocoaMarshmallows"],
  };
}

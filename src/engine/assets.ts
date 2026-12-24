import type { PixelImage } from "./framebuffer";
import { TRANSPARENT, type Palette } from "./palette";
import type { PaletteIndex, Point, Rect, SceneMeta } from "./types";

/** Loads a layer PNG and checks it only uses palette colours with fully on/off alpha. */
export async function loadPixelImage(url: string, palette: Palette): Promise<PixelImage> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load ${url}: HTTP ${response.status}`);
  }
  const bitmap = await createImageBitmap(await response.blob(), {
    // Without these, the browser may premultiply or colour-convert, shifting palette colours.
    premultiplyAlpha: "none",
    colorSpaceConversion: "none",
  });
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("OffscreenCanvas 2D context is not available");
  }
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
  const pixels = new Uint32Array(data.buffer.slice(0));

  for (let i = 0; i < pixels.length; i++) {
    const alpha = data[i * 4 + 3]!;
    if (alpha === 0) {
      pixels[i] = TRANSPARENT;
    } else if (alpha !== 255 || !palette.contains(pixels[i]!)) {
      const x = i % canvas.width;
      const y = Math.floor(i / canvas.width);
      throw new Error(`${url}: pixel (${x}, ${y}) is not an opaque palette colour; re-run tools/scene.py export`);
    }
  }
  return { width: canvas.width, height: canvas.height, pixels };
}

export async function loadSceneMeta(url: string): Promise<SceneMeta> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to load ${url}: HTTP ${response.status}`);
  }
  const json: unknown = await response.json();
  return parseSceneMeta(json, url);
}

/** Checks the fields the engine depends on, so a stale or hand-edited file fails loudly. */
function parseSceneMeta(json: unknown, source: string): SceneMeta {
  const fail = (what: string): never => {
    throw new Error(`${source}: ${what}`);
  };
  if (!isRecord(json)) fail("expected a JSON object");
  const meta = json as Record<string, unknown>;

  const size = meta["size"];
  if (!isRecord(size) || !isInteger(size["w"]) || !isInteger(size["h"])) fail("size must be {w, h}");

  const palette = meta["palette"];
  if (!Array.isArray(palette) || palette.length === 0 || !palette.every((c) => typeof c === "string")) {
    fail("palette must be a non-empty array of colour strings");
  }
  const background = meta["background"];
  if (!isInteger(background) || background < 0 || background >= (palette as unknown[]).length) {
    fail("background must be a palette index");
  }
  if (!isRecordOf(meta["rects"], isRect)) fail("rects must map names to {x, y, w, h}");
  if (!isRecordOf(meta["points"], isPoint)) fail("points must map names to {x, y}");

  return meta as SceneMeta;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isInteger(value: unknown): value is number {
  return Number.isInteger(value);
}

function isRecordOf<T>(value: unknown, check: (item: unknown) => item is T): value is Record<string, T> {
  return isRecord(value) && Object.values(value).every(check);
}

export function isPoint(value: unknown): value is Point {
  return isRecord(value) && isInteger(value["x"]) && isInteger(value["y"]);
}

export function isRect(value: unknown): value is Rect {
  return isRecord(value) && isPoint(value) && isInteger(value["w"]) && isInteger(value["h"]);
}

/** Makes the check for "is a slot of this scene's palette", for the fields only one scene reads. */
export function paletteIndexCheck(meta: SceneMeta): (value: unknown) => value is PaletteIndex {
  const size = meta.palette.length;
  return (value): value is PaletteIndex => isInteger(value) && value >= 0 && value < size;
}

/** A named rect from scene.json; throws with a clear message if the export is missing it. */
export function requireRect(meta: SceneMeta, name: string): Rect {
  const rect = meta.rects[name];
  if (!rect) {
    throw new Error(`scene.json has no rect "${name}"; re-run tools/scene.py export`);
  }
  return rect;
}

/** A named point from scene.json; throws with a clear message if the export is missing it. */
export function requirePoint(meta: SceneMeta, name: string): Point {
  const point = meta.points[name];
  if (!point) {
    throw new Error(`scene.json has no point "${name}"; re-run tools/scene.py export`);
  }
  return point;
}

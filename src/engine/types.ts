export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** Index into the scene palette. */
export type PaletteIndex = number;

/**
 * Contents of a scene's `scene.json` (written by `tools/scene.py export`).
 *
 * The engine only relies on the fields declared here. Scene-specific data (e.g. the
 * rainy window's glass panes) stays in the same file and is read by the scene itself.
 */
export interface SceneMeta {
  readonly size: { readonly w: number; readonly h: number };
  /** CSS hex colours ("#rrggbb"). Every pixel the scene draws uses one of these. */
  readonly palette: readonly string[];
  /** Palette index used for the page margins around the canvas. */
  readonly background: PaletteIndex;
  readonly rects: Readonly<Record<string, Rect>>;
  readonly points: Readonly<Record<string, Point>>;
  readonly [key: string]: unknown;
}

/** One entry of a scene's draw list. Layers are drawn in array order (back to front). */
export type LayerSpec =
  | {
      readonly kind: "image";
      /** File name inside the scene's asset directory. */
      readonly src: string;
    }
  | {
      /** Two images that replace each other, e.g. the lamp light on / off. */
      readonly kind: "toggle";
      readonly id: string;
      readonly on: string;
      readonly off: string;
      readonly initiallyOn: boolean;
    };

/** What it takes to show the scene once its meta data has been loaded. */
export interface SceneSetup {
  readonly layers: readonly LayerSpec[];
}

export interface SceneDefinition {
  readonly id: string;
  /** Directory under `public/` holding the layer PNGs and `scene.json`. */
  readonly assetDir: string;
  setup(meta: SceneMeta): SceneSetup;
}

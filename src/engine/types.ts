import type { FrameBuffer } from "./framebuffer";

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

/** Bounds a value is picked between, usually at random. */
export interface Range {
  readonly min: number;
  readonly max: number;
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

/** Something that moves: updated every fixed step, drawn every frame. */
export interface Effect {
  update(stepSeconds: number): void;
  draw(frame: FrameBuffer): void;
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
      /** Seconds for a full switch, shown as a Bayer-dithered changeover; 0 is instant. */
      readonly transitionSeconds: number;
      /** Slight, irregular dimming while on, like a warm bulb; omit for a steady light. */
      readonly flicker?: ToggleFlicker;
    }
  | {
      /** An effect instance created by the scene's setup (see src/effects/). */
      readonly kind: "effect";
      readonly effect: Effect;
    };

/** How a `toggle` layer's "on" image wavers in strength. */
export interface ToggleFlicker {
  /** Largest share of "on" pixels that fall back to the "off" image, 0..1. */
  readonly depth: number;
  /** Seconds of the slowest swell; faster ripples ride on top of it. */
  readonly periodSeconds: number;
}

/** Runtime handle for a `toggle` layer. */
export interface ToggleControl {
  readonly isOn: boolean;
  set(on: boolean): void;
}

/** What click handlers may change in the running scene. */
export interface SceneControls {
  /** The `toggle` layer with this id; throws if there is none. */
  toggle(id: string): ToggleControl;
  /**
   * Switches to another look of the same scene: its base definition or one of its
   * `variants`, by id. It dithers over like any scene switch; ignored while one is running.
   */
  switchScene(id: string): void;
}

/** What the engine lends a scene's click handlers on top of the scene's own layers. */
export interface EngineControls {
  switchScene(id: string): void;
}

/**
 * A clickable area. The cursor changes over it; nothing is highlighted, so the scene's
 * mood is left alone.
 */
export interface Hotspot {
  readonly id: string;
  readonly area: Rect;
  /** `point` is in internal pixels. */
  onClick(point: Point, scene: SceneControls): void;
}

/**
 * A source of sound in the scene (see src/sounds/).
 *
 * Takes a `BaseAudioContext` so the same code runs in a live `AudioContext` and in an
 * `OfflineAudioContext`, which is how levels are checked without listening.
 */
export interface Sound {
  /** Builds this sound's nodes into `output`. Called once, when sound is first switched on. */
  connect(context: BaseAudioContext, output: AudioNode): void;
  /**
   * Called every fixed step while sound is playing. `audioTime` is the context's current
   * time; sounds schedule their upcoming events (drops, swells) a little ahead of it.
   */
  update(stepSeconds: number, audioTime: number): void;
  /**
   * Stops for good: called once the scene's sounds have faded out after a scene switch.
   * Looping sources keep running (and using CPU) until stopped, even when nothing hears
   * them any more. Scenes build new Sound objects each time they are shown, so a disposed
   * one is never connected again.
   */
  dispose(): void;
}

export interface SceneSounds {
  /** Overall level of the scene's mix (0..1). Sources are balanced against each other. */
  readonly volume: number;
  readonly sources: readonly Sound[];
}

/** Where the engine's controls (speaker, next scene) go and their colours; see engine/overlay.ts. */
export interface OverlayStyle {
  /** Top-left corner of the 9x7 speaker, the right-most control; the others line up to its left. */
  readonly position: Point;
  /** Sound on, or the pointer over a control. */
  readonly color: PaletteIndex;
  /** Sound off, or a control at rest; pick something darker so it stays out of the way. */
  readonly dimColor: PaletteIndex;
}

export interface SceneSetup {
  readonly layers: readonly LayerSpec[];
  /** Where areas overlap, the later hotspot wins (like layers, later is "in front"). */
  readonly hotspots: readonly Hotspot[];
  /** Omit for a silent scene. */
  readonly sounds?: SceneSounds;
  readonly overlay: OverlayStyle;
}

export interface SceneDefinition {
  readonly id: string;
  /** Directory under `public/` holding the layer PNGs and `scene.json`. */
  readonly assetDir: string;
  /** What it takes to show the scene once its meta data has been loaded. */
  setup(meta: SceneMeta): SceneSetup;
  /**
   * Other looks of this scene that it switches to itself (e.g. the rainy room at
   * Christmas, after a click on its calendar). They share this scene's place in the
   * next/previous order, and stepping away and back returns to this definition.
   */
  readonly variants?: readonly SceneDefinition[];
}

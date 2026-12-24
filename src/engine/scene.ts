import { loadPixelImage, loadSceneMeta } from "./assets";
import type { FrameBuffer, PixelImage } from "./framebuffer";
import { containsPoint } from "./geometry";
import { Palette } from "./palette";
import { createToggleLayer } from "./toggleLayer";
import type {
  EngineControls,
  Hotspot,
  LayerSpec,
  OverlayStyle,
  Point,
  SceneControls,
  SceneDefinition,
  SceneMeta,
  SceneSounds,
  ToggleControl,
} from "./types";

/** A layer instance created from a `LayerSpec`. */
interface Layer {
  update(stepSeconds: number): void;
  draw(frame: FrameBuffer): void;
}

/** A loaded scene, ready to be updated and drawn by the loop. */
export interface SceneRuntime {
  readonly definition: SceneDefinition;
  readonly meta: SceneMeta;
  readonly palette: Palette;
  /** `undefined` for a silent scene. */
  readonly sounds: SceneSounds | undefined;
  readonly overlay: OverlayStyle;
  update(stepSeconds: number): void;
  draw(frame: FrameBuffer): void;
  /** The front-most hotspot under `point`, if any. */
  hotspotAt(point: Point): Hotspot | undefined;
  /** Runs the click handler of the hotspot under `point`. */
  click(point: Point, engine: EngineControls): void;
}

export async function loadScene(definition: SceneDefinition, baseUrl: string): Promise<SceneRuntime> {
  const assetUrl = (file: string): string => `${baseUrl}${definition.assetDir}/${file}`;

  const meta = await loadSceneMeta(assetUrl("scene.json"));
  const palette = new Palette(meta.palette);
  const setup = definition.setup(meta);

  // Checked here because drawing a layer of the wrong size throws, which would stop the loop.
  const loadLayerImage = async (file: string): Promise<PixelImage> => {
    const url = assetUrl(file);
    const picture = await loadPixelImage(url, palette);
    const { w, h } = meta.size;
    if (picture.width !== w || picture.height !== h) {
      throw new Error(`${url} is ${picture.width}x${picture.height}, but scene.json says ${w}x${h}; re-run tools/scene.py export`);
    }
    return picture;
  };

  // Each file is fetched once, even if several layers refer to it.
  const images = new Map<string, Promise<PixelImage>>();
  const image = (file: string): Promise<PixelImage> => {
    let pending = images.get(file);
    if (!pending) {
      pending = loadLayerImage(file);
      images.set(file, pending);
    }
    return pending;
  };

  const toggles = new Map<string, ToggleControl>();
  const layers = await Promise.all(
    setup.layers.map((spec) => createLayer(spec, image, (id, control) => {
      if (toggles.has(id)) {
        throw new Error(`Scene "${definition.id}" has two toggle layers with id "${id}"`);
      }
      toggles.set(id, control);
    })),
  );

  const toggle = (id: string): ToggleControl => {
    const control = toggles.get(id);
    if (!control) {
      throw new Error(`Scene "${definition.id}" has no toggle layer "${id}"`);
    }
    return control;
  };

  const hotspotAt = (point: Point): Hotspot | undefined =>
    setup.hotspots.findLast((hotspot) => containsPoint(hotspot.area, point));

  return {
    definition,
    meta,
    palette,
    sounds: setup.sounds,
    overlay: setup.overlay,
    update(stepSeconds) {
      for (const layer of layers) layer.update(stepSeconds);
    },
    draw(frame) {
      frame.clear(meta.background);
      for (const layer of layers) layer.draw(frame);
    },
    hotspotAt,
    click(point, engine) {
      const controls: SceneControls = { toggle, switchScene: engine.switchScene };
      hotspotAt(point)?.onClick(point, controls);
    },
  };
}

async function createLayer(
  spec: LayerSpec,
  image: (file: string) => Promise<PixelImage>,
  registerToggle: (id: string, control: ToggleControl) => void,
): Promise<Layer> {
  switch (spec.kind) {
    case "image": {
      const picture = await image(spec.src);
      return { update: () => {}, draw: (frame) => frame.drawImage(picture) };
    }
    case "toggle": {
      const [on, off] = await Promise.all([image(spec.on), image(spec.off)]);
      const layer = createToggleLayer({
        on,
        off,
        initiallyOn: spec.initiallyOn,
        transitionSeconds: spec.transitionSeconds,
        flicker: spec.flicker,
      });
      registerToggle(spec.id, layer.control);
      return layer;
    }
    case "effect":
      return spec.effect;
  }
}
